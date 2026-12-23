def build_research_plan_structure(instruction: str, industry: str) -> dict:
    return {
        "topic": instruction.strip(),
        "industry_context": industry,
        "live_web_access": False,
        "framework_sections": [
            "Research Objectives & Key Questions",
            "Competitor / Market Evaluation Criteria",
            "Information Gaps Requiring External Sources",
            "Recommended Next Steps",
        ],
    }
