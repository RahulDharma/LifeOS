def analyze_marketing_request(instruction: str) -> dict:
    lowered = instruction.lower()
    wants_publish = any(kw in lowered for kw in ("publish", "post to", "launch campaign", "send blast"))
    return {
        "wants_external_publish": wants_publish,
        "external_channels_connected": False,
    }
