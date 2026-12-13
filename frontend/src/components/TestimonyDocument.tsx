import { useMemo, type RefObject } from 'react';
import type { SimilarSegmentHit, TestimonyData } from '../api/types';
import type { ReaderRole } from '../readerUrl';
import { DocumentText } from './DocumentText';
import { TapeFooter } from './TapeFooter';
import {
    buildDocumentLayout,
    buildExcerptHighlights,
    type DocumentTextHit,
} from './documentModel';
import { useDocumentPosition } from './useDocumentPosition';
import type { Range } from '../api/types';

interface TestimonyDocumentProps {
    data: TestimonyData;
    anchor: number;
    role: ReaderRole;
    searchHits?: DocumentTextHit[];
    currentSearchOccurrence?: {
        idx: number;
        range: Range;
    };
    highlightedExcerpt?: SimilarSegmentHit;
    onAnchorChange: (anchor: number) => void;
    textRef: RefObject<HTMLDivElement | null>;
    onBackToSimilarity?: () => void;
}

export const TestimonyDocument = ({
    data,
    anchor,
    role,
    searchHits,
    currentSearchOccurrence,
    highlightedExcerpt,
    onAnchorChange,
    textRef,
    onBackToSimilarity,
}: TestimonyDocumentProps) => {
    const layout = useMemo(
        () => buildDocumentLayout(data.sentences),
        [data.sentences],
    );
    const excerptHighlights = useMemo(
        () =>
            highlightedExcerpt
                ? buildExcerptHighlights(data.sentences, highlightedExcerpt)
                : [],
        [data.sentences, highlightedExcerpt],
    );
    const textHits = useMemo(
        () => [...(searchHits ?? []), ...excerptHighlights],
        [excerptHighlights, searchHits],
    );
    const { containerRef, currentPosition, updateCurrentPosition } =
        useDocumentPosition({
            layout,
            anchor,
            idPrefix: role,
            onAnchorChange,
        });
    const tapeLength = currentPosition
        ? data.tape_durations[String(currentPosition.tape)]
        : undefined;

    return (
        <div
            ref={containerRef}
            className="relative flex h-[calc(100vh-12rem)] min-h-0 flex-col overflow-y-auto leading-[1.65] text-lg lg:h-full lg:flex-1"
            onScroll={updateCurrentPosition}
        >
            <DocumentText
                layout={layout}
                idPrefix={role}
                containerRef={textRef}
                searchHits={textHits}
                currentSearchOccurrence={currentSearchOccurrence}
                onBackToSimilarity={onBackToSimilarity}
            />
            {currentPosition && (
                <TapeFooter
                    tape={currentPosition.tape}
                    seconds={currentPosition.seconds}
                    duration={tapeLength}
                />
            )}
        </div>
    );
};
