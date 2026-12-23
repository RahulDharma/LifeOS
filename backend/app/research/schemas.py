from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

ResearchCategory = Literal[
    "competitor_analysis",
    "market_research",
    "industry_research",
    "product_comparison",
    "pricing_analysis",
    "business_opportunities",
    "technology_research",
    "general_research",
]

SearchDepth = Literal["basic", "advanced"]


class SearchSource(BaseModel):
    title: str
    url: str
    domain: str
    snippet: str = ""
    published_date: str | None = None
    content: str = ""
    retrieved_at: datetime
    score: float | None = None


class SearchRequest(BaseModel):
    query: str = Field(min_length=2, max_length=500)
    category: ResearchCategory = "general_research"
    search_depth: SearchDepth = "basic"
    max_results: int = Field(default=5, ge=1, le=10)
    topic: Literal["general", "news"] = "general"
    days: int | None = Field(default=None, ge=1, le=365)
    include_domains: list[str] = Field(default_factory=list)
    exclude_domains: list[str] = Field(default_factory=list)


class SearchResponse(BaseModel):
    query: str
    category: ResearchCategory = "general_research"
    search_depth: SearchDepth = "basic"
    provider: str = "tavily"
    live_search_performed: bool = False
    total_results: int = 0
    results: list[SearchSource] = Field(default_factory=list)
    retrieved_at: datetime
    error: str | None = None


class CitationItem(BaseModel):
    id: int
    title: str
    url: str
    domain: str
    published_date: str | None = None
    snippet: str = ""


class ResearchReportStructure(BaseModel):
    research_question: str
    research_type: ResearchCategory = "general_research"
    executive_summary: str
    key_findings: list[str] = Field(default_factory=list)
    detailed_analysis: str = ""
    comparisons: list[str] = Field(default_factory=list)
    opportunities: list[str] = Field(default_factory=list)
    risks: list[str] = Field(default_factory=list)
    recommendations: list[str] = Field(default_factory=list)
    information_gaps: list[str] = Field(default_factory=list)
    contradictions: list[str] = Field(default_factory=list)
    citations: list[CitationItem] = Field(default_factory=list)
    live_web_used: bool = False


class ResearchReportCreateRequest(BaseModel):
    query: str = Field(min_length=2, max_length=500)
    category: ResearchCategory = "general_research"
    search_depth: SearchDepth = "advanced"
    max_results: int = Field(default=6, ge=1, le=10)
    days: int | None = Field(default=None, ge=1, le=365)
    include_domains: list[str] = Field(default_factory=list)
    exclude_domains: list[str] = Field(default_factory=list)
    conversation_id: UUID | None = None
    provider: str | None = None
    model: str | None = None
    save_report: bool = True


class ResearchReportResponse(BaseModel):
    id: UUID | None = None
    business_id: UUID
    conversation_id: UUID | None = None
    research_query: str
    research_type: str
    report: ResearchReportStructure
    sources: list[SearchSource] = Field(default_factory=list)
    provider: str | None = None
    model: str | None = None
    created_at: datetime | None = None
