import html
import re
from datetime import datetime, timezone
from urllib.parse import urlparse, urlunparse

from app.research.schemas import SearchSource

_SCRIPT_STYLE_RE = re.compile(r"<(script|style|noscript)[^>]*>.*?</\1>", re.IGNORECASE | re.DOTALL)
_HTML_TAG_RE = re.compile(r"<[^>]+>")
_WHITESPACE_RE = re.compile(r"\s+")
_PROMPT_INJECTION_RE = re.compile(
    r"(ignore (all |any )?previous instructions|system prompt:|you are now |assistant:|<\|im_start\|>)",
    re.IGNORECASE,
)


def is_valid_http_url(url: str) -> bool:
    try:
        parsed = urlparse(url.strip())
        return parsed.scheme in ("http", "https") and bool(parsed.netloc)
    except Exception:
        return False


def normalize_url(url: str) -> str:
    parsed = urlparse(url.strip())
    path = parsed.path.rstrip("/") or "/"
    return urlunparse((parsed.scheme.lower(), parsed.netloc.lower(), path, "", parsed.query, ""))


def extract_domain(url: str) -> str:
    try:
        host = urlparse(url).netloc.lower()
        return host.removeprefix("www.") or "unknown"
    except Exception:
        return "unknown"


def sanitize_untrusted_text(raw: str | None, max_chars: int = 1800) -> str:
    """Strip HTML/scripts and neutralize prompt-injection patterns from webpage text."""
    if not raw:
        return ""
    cleaned = _SCRIPT_STYLE_RE.sub(" ", raw)
    cleaned = _HTML_TAG_RE.sub(" ", cleaned)
    cleaned = html.unescape(cleaned)
    cleaned = _PROMPT_INJECTION_RE.sub("[untrusted-text-redacted]", cleaned)
    cleaned = _WHITESPACE_RE.sub(" ", cleaned).strip()
    if len(cleaned) > max_chars:
        return cleaned[:max_chars].rstrip() + "..."
    return cleaned


def extract_and_deduplicate_sources(raw_items: list[dict], max_results: int = 8) -> list[SearchSource]:
    """Validate, sanitize, and deduplicate search result items into SearchSource objects."""
    seen_urls: set[str] = set()
    sources: list[SearchSource] = []
    now = datetime.now(timezone.utc)

    for item in raw_items:
        url = str(item.get("url") or "").strip()
        if not is_valid_http_url(url):
            continue
        norm = normalize_url(url)
        if norm in seen_urls:
            continue
        seen_urls.add(norm)

        title = sanitize_untrusted_text(str(item.get("title") or ""), max_chars=240) or extract_domain(url)
        snippet = sanitize_untrusted_text(
            str(item.get("content") or item.get("snippet") or ""),
            max_chars=600,
        )
        raw_content = sanitize_untrusted_text(
            str(item.get("raw_content") or item.get("content") or ""),
            max_chars=2200,
        )
        pub_date = item.get("published_date")
        published_date = str(pub_date).strip() if pub_date else None
        if published_date == "":
            published_date = None

        score_val = item.get("score")
        score = float(score_val) if isinstance(score_val, (int, float)) else None

        sources.append(
            SearchSource(
                title=title,
                url=url,
                domain=extract_domain(url),
                snippet=snippet,
                published_date=published_date,
                content=raw_content or snippet,
                retrieved_at=now,
                score=score,
            )
        )
        if len(sources) >= max_results:
            break

    return sources
