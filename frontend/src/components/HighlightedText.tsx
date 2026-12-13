import type { Range } from '../api/types';

interface HighlightedTextProps {
    text: string;
    ranges: Range[];
    currentRange?: Range;
    excerptRanges?: Range[];
}

export const HighlightedText = ({
    text,
    ranges,
    currentRange,
    excerptRanges = [],
}: HighlightedTextProps) => {
    const parts = [];
    const boundaries = [
        0,
        text.length,
        ...ranges.flatMap(({ start, end }) => [start, end]),
        ...excerptRanges.flatMap(({ start, end }) => [start, end]),
        ...(currentRange ? [currentRange.start, currentRange.end] : []),
    ]
        .filter((position) => position >= 0 && position <= text.length)
        .sort((left, right) => left - right);
    const uniqueBoundaries = [...new Set(boundaries)];

    for (let index = 0; index < uniqueBoundaries.length - 1; index += 1) {
        const start = uniqueBoundaries[index];
        const end = uniqueBoundaries[index + 1];
        if (start === end) {
            continue;
        }

        const isCovered = (range: Range) =>
            range.start <= start && range.end >= end;
        const isCurrent = currentRange && isCovered(currentRange);
        const isExcerpt = excerptRanges.some(isCovered);
        const isSearch = ranges.some(isCovered);

        if (isCurrent || isExcerpt || isSearch) {
            const className = isCurrent
                ? 'bg-amber-300'
                : isSearch
                  ? 'bg-blue-300'
                  : 'bg-gray-200';
            parts.push(
                <mark key={`${start}-${end}-${index}`} className={className}>
                    {text.slice(start, end)}
                </mark>,
            );
        } else {
            parts.push(text.slice(start, end));
        }
    }

    return <>{parts}</>;
};
