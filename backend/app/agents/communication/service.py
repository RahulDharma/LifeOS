def classify_communication_intent(instruction: str) -> dict:
    lowered = instruction.lower()
    is_draft = any(
        kw in lowered
        for kw in ("draft", "write", "compose", "reply", "follow-up", "follow up", "send", "email")
    )
    is_send_request = any(kw in lowered for kw in ("send ", "reply to", "email "))
    urgency = "high" if any(kw in lowered for kw in ("urgent", "delayed", "asap", "immediately")) else "normal"
    return {
        "mode": "draft_and_propose" if is_draft else "summarize_and_triage",
        "requires_external_approval": is_send_request or is_draft,
        "urgency": urgency,
        "gmail_connected": False,
    }
