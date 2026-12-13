import type { Range } from '../api/types';
import { faArrowLeft } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';

interface HighlightedTextProps {
    text: string;
    ranges: Range[];
    currentRange?: Range;
    excerptRanges?: Range[];
    showBackButton?: boolean;
    onBackToSimilarity?: () => void;
}

export const HighlightedText = ({
    text,
    ranges,
    currentRange,
    excerptRanges = [],
    showBackButton = false,
    onBackToSimilarity,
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
    let hasRenderedBackButton = false;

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
                    {showBackButton &&
                        isExcerpt &&
                        !hasRenderedBackButton &&
                        onBackToSimilarity && (
                            <button
                                type="button"
                                aria-label="Return to source similarity query"
                                title="Return to source similarity query"
                                className="mr-1 inline-grid h-4 w-4 place-items-center rounded-sm bg-white/80 text-gray-600 hover:bg-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-gray-500"
                                onClick={(event) => {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    onBackToSimilarity();
                                }}
                            >
                                <FontAwesomeIcon
                                    icon={faArrowLeft}
                                    aria-hidden="true"
                                    className="h-2.5 w-2.5"
                                />
                            </button>
                        )}
                    {text.slice(start, end)}
                </mark>,
            );
            if (showBackButton && isExcerpt && onBackToSimilarity) {
                hasRenderedBackButton = true;
            }
        } else {
            parts.push(text.slice(start, end));
        }
    }

    return <>{parts}</>;
};
