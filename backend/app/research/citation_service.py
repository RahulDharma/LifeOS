from app.research.schemas import CitationItem, SearchSource


def build_citations(sources: list[SearchSource]) -> list[CitationItem]:
    """Build deterministic numbered citations from extracted web sources.

    Never fabricates URLs or publication dates.
    """
    citations: list[CitationItem] = []
    for idx, src in enumerate(sources, start=1):
        citations.append(
            CitationItem(
                id=idx,
                title=src.title,
                url=src.url,
                domain=src.domain,
                published_date=src.published_date,
                snippet=src.snippet[:280] if src.snippet else "",
            )
        )
    return citations
