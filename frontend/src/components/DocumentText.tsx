import { memo, useMemo, type RefObject } from 'react';
import type { Range, TestimonySearchResponse } from '../api/types';
import type { DocumentLayout, TranscriptSegment } from './documentModel';
import { HighlightedText } from './HighlightedText';

type SearchHit = Pick<
    TestimonySearchResponse['hits'][number],
    'idx' | 'ranges'
> & {
    kind?: 'excerpt';
};

const EMPTY_SEARCH_HITS: SearchHit[] = [];

interface DocumentSegmentProps {
    segment: TranscriptSegment;
    idPrefix: string;
    ranges?: Range[];
    currentRange?: Range;
    excerptRanges?: Range[];
    highlightSeparator?: boolean;
    showBackButton?: boolean;
    onBackToSimilarity?: () => void;
}

const DocumentSegment = memo(
    ({
        segment,
        idPrefix,
        ranges,
        currentRange,
        excerptRanges,
        highlightSeparator,
        showBackButton,
        onBackToSimilarity,
    }: DocumentSegmentProps) => {
        let textOffset = 0;
        let hasRenderedBackButton = false;
        const parts = segment.parts.map((part, index) => {
            const text = typeof part === 'string' ? part : part.text;
            const start = textOffset;
            const end = start + text.length;
            textOffset = end;
            const localRanges = (ranges ?? []).flatMap((range) => {
                const overlapStart = Math.max(start, range.start);
                const overlapEnd = Math.min(end, range.end);
                return overlapStart < overlapEnd
                    ? [
                          {
                              start: overlapStart - start,
                              end: overlapEnd - start,
                          },
                      ]
                    : [];
            });
            const localExcerptRanges = (excerptRanges ?? []).flatMap(
                (range) => {
                    const overlapStart = Math.max(start, range.start);
                    const overlapEnd = Math.min(end, range.end);
                    return overlapStart < overlapEnd
                        ? [
                              {
                                  start: overlapStart - start,
                                  end: overlapEnd - start,
                              },
                          ]
                        : [];
                },
            );
            const localCurrentRange =
                currentRange &&
                Math.max(start, currentRange.start) <
                    Math.min(end, currentRange.end)
                    ? {
                          start: Math.max(start, currentRange.start) - start,
                          end: Math.min(end, currentRange.end) - start,
                      }
                    : undefined;
            const showBackButtonForPart =
                showBackButton &&
                !hasRenderedBackButton &&
                localExcerptRanges.length > 0;
            if (showBackButtonForPart) {
                hasRenderedBackButton = true;
            }

            if (typeof part === 'string') {
                return localRanges.length > 0 ||
                    localExcerptRanges.length > 0 ? (
                    <HighlightedText
                        key={`text-${index}`}
                        text={part}
                        ranges={localRanges}
                        currentRange={localCurrentRange}
                        excerptRanges={localExcerptRanges}
                        showBackButton={showBackButtonForPart}
                        onBackToSimilarity={onBackToSimilarity}
                    />
                ) : (
                    part
                );
            }

            return (
                <span
                    key={part.index}
                    id={`${idPrefix}-word-${part.index}`}
                    data-word-index={part.index}
                >
                    {localRanges.length > 0 || localExcerptRanges.length > 0 ? (
                        <HighlightedText
                            text={part.text}
                            ranges={localRanges}
                            currentRange={localCurrentRange}
                            excerptRanges={localExcerptRanges}
                            showBackButton={showBackButtonForPart}
                            onBackToSimilarity={onBackToSimilarity}
                        />
                    ) : (
                        part.text
                    )}
                </span>
            );
        });

        return (
            <span
                data-segment-index={segment.idx}
                data-keywords={JSON.stringify(
                    segment.keywords.map(({ id, label }) => ({ id, label })),
                )}
                data-entity-ids={JSON.stringify(segment.entityIds)}
            >
                {segment.dividerBefore && (
                    <hr className="my-4 border-gray-300" />
                )}
                {parts}
                {highlightSeparator ? (
                    <mark className="bg-gray-200"> </mark>
                ) : (
                    ' '
                )}
            </span>
        );
    },
);

interface DocumentTextProps {
    layout: DocumentLayout;
    idPrefix: string;
    containerRef?: RefObject<HTMLDivElement | null>;
    searchHits?: SearchHit[];
    currentSearchOccurrence?: {
        idx: number;
        range: Range;
    };
    onBackToSimilarity?: () => void;
}

export const DocumentText = memo(
    ({
        layout,
        idPrefix,
        containerRef,
        searchHits = EMPTY_SEARCH_HITS,
        currentSearchOccurrence,
        onBackToSimilarity,
    }: DocumentTextProps) => {
        const rangesBySentence = useMemo(() => {
            const rangesByIndex = new Map<
                number,
                { search: Range[]; excerpt: Range[] }
            >();
            for (const hit of searchHits) {
                const ranges = rangesByIndex.get(hit.idx) ?? {
                    search: [],
                    excerpt: [],
                };
                ranges[hit.kind === 'excerpt' ? 'excerpt' : 'search'].push(
                    ...hit.ranges,
                );
                rangesByIndex.set(hit.idx, ranges);
            }
            return rangesByIndex;
        }, [searchHits]);
        const excerptSeparatorSegments = useMemo(() => {
            const separatorSegments = new Set<number>();
            for (
                let index = 0;
                index < layout.segments.length - 1;
                index += 1
            ) {
                const previousSegment = layout.segments[index];
                const currentSegment = layout.segments[index + 1];
                const previousTextLength = previousSegment.parts.reduce(
                    (length, part) =>
                        length +
                        (typeof part === 'string'
                            ? part.length
                            : part.text.length),
                    0,
                );
                const previousExcerptRanges =
                    rangesBySentence.get(previousSegment.idx)?.excerpt ?? [];
                const currentExcerptRanges =
                    rangesBySentence.get(currentSegment.idx)?.excerpt ?? [];
                const excerptContinues =
                    previousExcerptRanges.some(
                        (range) => range.end === previousTextLength,
                    ) &&
                    currentExcerptRanges.some((range) => range.start === 0);

                if (excerptContinues) {
                    separatorSegments.add(previousSegment.idx);
                }
            }
            return separatorSegments;
        }, [layout.segments, rangesBySentence]);
        const firstExcerptSegment = useMemo(
            () =>
                searchHits.find((hit) => hit.kind === 'excerpt')?.idx ??
                undefined,
            [searchHits],
        );

        return (
            <div ref={containerRef} className="flex-1 pb-12">
                {layout.segments.map((segment) => (
                    <DocumentSegment
                        key={segment.idx}
                        segment={segment}
                        idPrefix={idPrefix}
                        ranges={rangesBySentence.get(segment.idx)?.search}
                        excerptRanges={
                            rangesBySentence.get(segment.idx)?.excerpt
                        }
                        currentRange={
                            currentSearchOccurrence?.idx === segment.idx
                                ? currentSearchOccurrence.range
                                : undefined
                        }
                        highlightSeparator={excerptSeparatorSegments.has(
                            segment.idx,
                        )}
                        showBackButton={segment.idx === firstExcerptSegment}
                        onBackToSimilarity={onBackToSimilarity}
                    />
                ))}
            </div>
        );
    },
);
