from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class TestimonySummary(BaseModel):
    id: str
    name: str
    language: str
    interview_date: str | None
    location: str | None
    duration: str | None
    thumbnail_url: str | None


class TestimonyBio(BaseModel):
    model_config = ConfigDict(extra="allow")

    FullName: str


class TestimonyMetadata(BaseModel):
    model_config = ConfigDict(extra="allow")

    Bio: TestimonyBio


class Keyword(BaseModel):
    id: int
    label: str
    weight: float


class Sentence(BaseModel):
    idx: int
    tape: int
    word_start: int
    start_char: int
    end_char: int
    text: str
    start_tc: float
    end_tc: float
    tc_source: Literal["matched", "interpolated", "no_tokens"]
    matched_ratio: float
    keywords: list[Keyword]
    entity_ids: list[str] = Field(default_factory=list)


class TestimonyData(BaseModel):
    document_id: str
    tapes: int
    tape_durations: dict[int, float]
    sentences: list[Sentence]


class Range(BaseModel):
    start: int
    end: int


class DocHit(BaseModel):
    idx: int
    tape: int
    text: str
    anchor: int
    ranges: list[Range]


class DocSearchResponse(BaseModel):
    total_sentences: int
    hits: list[DocHit]
    truncated: bool


class TestimonySearchResult(TestimonySummary):
    name_match: bool = False
    transcript_hits: int = 0
    snippets: list[DocHit] = Field(default_factory=list)


class SimilarSegmentsRequest(BaseModel):
    source_document_id: str
    text: str = Field(min_length=3, max_length=2000)
    source_keyword_ids: list[int] = Field(default_factory=list)
    source_entity_ids: list[str] = Field(default_factory=list)
    target_language: str | None = None
    min_score: float = 0.45
    limit_docs: int = 15
    segments_per_doc: int = 3


class SimilarSegmentHit(BaseModel):
    segment_id: str
    document_id: str
    tape: int
    text: str
    score: float
    start_char: int
    end_char: int
    anchor: int = 0  # word index the reader scrolls to
    start_tc: float | None = None
    end_tc: float | None = None
    sentence_start_idx: int
    sentence_end_idx: int
    matched_entities: list[str] = Field(default_factory=list)
    matched_keyword_labels: list[str] = Field(default_factory=list)


class SimilarDocumentGroup(BaseModel):
    document_id: str
    max_score: float
    segments: list[SimilarSegmentHit]


class SimilarSegmentsResponse(BaseModel):
    total_documents: int
    groups: list[SimilarDocumentGroup]
    query_entities: list[str]