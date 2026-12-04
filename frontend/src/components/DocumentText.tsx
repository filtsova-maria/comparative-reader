import { memo, useMemo } from 'react';
import type { Range, TestimonySearchResponse } from '../api/types';
import type { DocumentLayout, TranscriptSegment } from './documentModel';
import { HighlightedText } from './HighlightedText';

type SearchHit = Pick<
    TestimonySearchResponse['hits'][number],
    'idx' | 'ranges'
>;

const EMPTY_SEARCH_HITS: SearchHit[] = [];

interface DocumentSegmentProps {
    segment: TranscriptSegment;
    idPrefix: string;
    ranges?: Range[];
}

const DocumentSegment = memo(
    ({ segment, idPrefix, ranges }: DocumentSegmentProps) => {
        let textOffset = 0;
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

            if (typeof part === 'string') {
                return localRanges.length > 0 ? (
                    <HighlightedText
                        key={`text-${index}`}
                        text={part}
                        ranges={localRanges}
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
                    {localRanges.length > 0 ? (
                        <HighlightedText
                            text={part.text}
                            ranges={localRanges}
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
                {parts}{' '}
            </span>
        );
    },
);

interface DocumentTextProps {
    layout: DocumentLayout;
    idPrefix: string;
    searchHits?: SearchHit[];
}

export const DocumentText = memo(
    ({
        layout,
        idPrefix,
        searchHits = EMPTY_SEARCH_HITS,
    }: DocumentTextProps) => {
        const rangesBySentence = useMemo(() => {
            const rangesByIndex = new Map<number, Range[]>();
            for (const hit of searchHits) {
                const ranges = rangesByIndex.get(hit.idx) ?? [];
                ranges.push(...hit.ranges);
                rangesByIndex.set(hit.idx, ranges);
            }
            return rangesByIndex;
        }, [searchHits]);

        return (
            <div className="flex-1 pb-12">
                {layout.segments.map((segment) => (
                    <DocumentSegment
                        key={segment.idx}
                        segment={segment}
                        idPrefix={idPrefix}
                        ranges={rangesBySentence.get(segment.idx)}
                    />
                ))}
            </div>
        );
    },
);
