import re
from uuid import UUID

import httpx
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.integrations.google_oauth import get_valid_access_token
from app.integrations.schemas import (
    ContactCrmMatch,
    GoogleContactDetailResponse,
    GoogleContactListResponse,
    GoogleContactSummary,
)
from app.models.crm_bi import Customer
from app.research.source_extractor import sanitize_untrusted_text

PEOPLE_CONNECTIONS_URL = "https://people.googleapis.com/v1/people/me/connections"
PEOPLE_SEARCH_URL = "https://people.googleapis.com/v1/people:searchContacts"
PEOPLE_BASE_URL = "https://people.googleapis.com/v1"
_SAFE_RESOURCE_RE = re.compile(r"^(people/)?[A-Za-z0-9._-]{2,128}$")


def normalize_resource_name(resource_name: str) -> str:
    cleaned = resource_name.strip()
    if not _SAFE_RESOURCE_RE.match(cleaned):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid Google Contact resource name.",
        )
    return cleaned if cleaned.startswith("people/") else f"people/{cleaned}"


def _parse_person(person: dict) -> GoogleContactSummary:
    resource_name = str(person.get("resourceName") or "")
    names = person.get("names") or []
    display_name = (
        sanitize_untrusted_text(str(names[0].get("displayName") or ""), max_chars=160)
        if names
        else ""
    )

    emails = [
        str(e.get("value")).strip()
        for e in (person.get("emailAddresses") or [])
        if e.get("value")
    ]
    phones = [
        str(p.get("value")).strip()
        for p in (person.get("phoneNumbers") or [])
        if p.get("value")
    ]
    orgs = person.get("organizations") or []
    organization = (
        sanitize_untrusted_text(str(orgs[0].get("name") or ""), max_chars=140)
        if orgs
        else ""
    )
    job_title = (
        sanitize_untrusted_text(str(orgs[0].get("title") or ""), max_chars=120)
        if orgs
        else ""
    )
    photos = person.get("photos") or []
    photo_url = str(photos[0].get("url")) if photos and photos[0].get("url") else None

    if not display_name:
        display_name = emails[0] if emails else (phones[0] if phones else "(No name)")

    return GoogleContactSummary(
        resource_name=resource_name,
        display_name=display_name,
        emails=emails,
        phones=phones,
        organization=organization,
        job_title=job_title,
        photo_url=photo_url,
    )


def annotate_duplicates_and_crm_matches(
    db: Session,
    *,
    business_id: UUID,
    contacts: list[GoogleContactSummary],
) -> int:
    """Flag duplicate contacts and attach non-mutating CRM customer match suggestions."""
    customers = list(
        db.execute(
            select(Customer).where(
                Customer.business_id == business_id,
                Customer.status == "active",
            )
        )
        .scalars()
        .all()
    )
    by_email: dict[str, list[Customer]] = {}
    by_name: dict[str, list[Customer]] = {}
    for cust in customers:
        if cust.email:
            by_email.setdefault(cust.email.strip().lower(), []).append(cust)
        if cust.name:
            by_name.setdefault(cust.name.strip().lower(), []).append(cust)

    seen_emails: dict[str, str] = {}
    seen_name_phone: dict[tuple[str, str], str] = {}
    duplicate_count = 0

    for contact in contacts:
        # 1. Duplicate detection
        for em in contact.emails:
            em_low = em.lower()
            if em_low in seen_emails:
                contact.is_duplicate = True
                contact.duplicate_reason = f"Duplicate email ({em_low})"
                break
            seen_emails[em_low] = contact.resource_name

        if not contact.is_duplicate and contact.phones:
            key = (contact.display_name.lower(), contact.phones[0])
            if key in seen_name_phone:
                contact.is_duplicate = True
                contact.duplicate_reason = f"Duplicate name & phone ({contact.display_name})"
            else:
                seen_name_phone[key] = contact.resource_name

        if contact.is_duplicate:
            duplicate_count += 1

        # 2. Non-mutating CRM matching
        matched_ids: set[str] = set()
        matches: list[ContactCrmMatch] = []
        for em in contact.emails:
            for cust in by_email.get(em.lower(), []):
                cid = str(cust.id)
                if cid not in matched_ids:
                    matched_ids.add(cid)
                    matches.append(
                        ContactCrmMatch(
                            customer_id=cid,
                            customer_name=cust.name,
                            customer_email=cust.email,
                            customer_company=cust.company,
                            customer_stage=cust.stage,
                            match_reason="email_exact",
                        )
                    )
        if not matches:
            for cust in by_name.get(contact.display_name.lower(), []):
                cid = str(cust.id)
                if cid not in matched_ids:
                    matched_ids.add(cid)
                    matches.append(
                        ContactCrmMatch(
                            customer_id=cid,
                            customer_name=cust.name,
                            customer_email=cust.email,
                            customer_company=cust.company,
                            customer_stage=cust.stage,
                            match_reason="name_suggested",
                        )
                    )
        contact.crm_matches = matches

    return duplicate_count


def _handle_people_error(resp: httpx.Response, action: str) -> None:
    if resp.status_code == 401:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google Contacts authorization expired or revoked. Please reconnect.",
        )
    if resp.status_code == 403:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Missing Google Contacts read permission (contacts.readonly).",
        )
    if resp.status_code == 404:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Google Contact not found.",
        )
    if resp.status_code == 429:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Google People API rate limit exceeded. Please try again shortly.",
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Google People API error ({resp.status_code}) while {action}.",
        )


async def list_google_contacts(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    page_size: int = 25,
    page_token: str | None = None,
) -> GoogleContactListResponse:
    access_token = await get_valid_access_token(
        db, user_id=user_id, business_id=business_id, provider="google_contacts"
    )
    params: dict[str, str | int] = {
        "personFields": "names,emailAddresses,phoneNumbers,organizations,photos",
        "pageSize": min(max(1, page_size), 50),
        "sortOrder": "FIRST_NAME_ASCENDING",
    }
    if page_token:
        params["pageToken"] = page_token

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.get(
            PEOPLE_CONNECTIONS_URL,
            params=params,
            headers={"Authorization": f"Bearer {access_token}"},
        )
    _handle_people_error(resp, "listing contacts")
    data = resp.json()
    contacts = [_parse_person(p) for p in (data.get("connections") or [])]
    dup_count = annotate_duplicates_and_crm_matches(db, business_id=business_id, contacts=contacts)
    return GoogleContactListResponse(
        contacts=contacts,
        next_page_token=data.get("nextPageToken"),
        total_people=int(data.get("totalPeople") or len(contacts)),
        duplicate_count=dup_count,
    )


async def search_google_contacts(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    query: str,
    page_size: int = 20,
) -> GoogleContactListResponse:
    cleaned = query.strip()
    if not cleaned:
        return GoogleContactListResponse(contacts=[], total_people=0, duplicate_count=0)

    access_token = await get_valid_access_token(
        db, user_id=user_id, business_id=business_id, provider="google_contacts"
    )
    params: dict[str, str | int] = {
        "query": cleaned,
        "readMask": "names,emailAddresses,phoneNumbers,organizations,photos",
        "pageSize": min(max(1, page_size), 30),
    }

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.get(
            PEOPLE_SEARCH_URL,
            params=params,
            headers={"Authorization": f"Bearer {access_token}"},
        )
    _handle_people_error(resp, "searching contacts")
    data = resp.json()
    contacts = [
        _parse_person(item.get("person") or {})
        for item in (data.get("results") or [])
        if item.get("person")
    ]
    dup_count = annotate_duplicates_and_crm_matches(db, business_id=business_id, contacts=contacts)
    return GoogleContactListResponse(
        contacts=contacts,
        next_page_token=None,
        total_people=len(contacts),
        duplicate_count=dup_count,
    )


async def get_google_contact_detail(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    resource_name: str,
) -> GoogleContactDetailResponse:
    norm_name = normalize_resource_name(resource_name)
    access_token = await get_valid_access_token(
        db, user_id=user_id, business_id=business_id, provider="google_contacts"
    )
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.get(
            f"{PEOPLE_BASE_URL}/{norm_name}",
            params={"personFields": "names,emailAddresses,phoneNumbers,organizations,photos,biographies,addresses"},
            headers={"Authorization": f"Bearer {access_token}"},
        )
    _handle_people_error(resp, "reading contact details")
    person = resp.json()
    summary = _parse_person(person)
    annotate_duplicates_and_crm_matches(db, business_id=business_id, contacts=[summary])
    bios = person.get("biographies") or []
    biography = sanitize_untrusted_text(str(bios[0].get("value") or ""), max_chars=1200) if bios else ""
    addresses = [
        sanitize_untrusted_text(str(a.get("formattedValue") or ""), max_chars=240)
        for a in (person.get("addresses") or [])
        if a.get("formattedValue")
    ]
    return GoogleContactDetailResponse(
        **summary.model_dump(),
        biography=biography,
        addresses=addresses,
    )
