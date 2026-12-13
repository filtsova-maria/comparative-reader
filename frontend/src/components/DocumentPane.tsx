import { useLocation } from 'react-router';
import {
    useTestimonyData,
    useTestimonyMetadata,
    useTestimonySearch,
} from '../api/queries';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useReaderPaneUrlState } from '../hooks/useReaderUrlState';
import { parseReaderUrl, type ReaderRole } from '../readerUrl';
import { TestimonyDocument } from './TestimonyDocument';
import { DocumentPaneHeader } from './DocumentPaneHeader';
import { SearchResultsPopover } from './SearchResultsPopover';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SimilarSegmentHit } from '../api/types';
import {
    useTextSelection,
    type SelectionKeyword,
} from '../hooks/useTextSelection';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSpinner } from '@fortawesome/free-solid-svg-icons';

interface DocumentPaneProps {
    role: ReaderRole;
    onSelectionChange?: (
        selection: string,
        keywords: SelectionKeyword[],
        entityIds: string[],
    ) => void;
    highlightedExcerpt?: SimilarSegmentHit;
    selectionToRestore?: {
        text: string;
        nonce: number;
    };
    onBackToSimilarity?: () => void;
}

export const DocumentPane = ({
    role,
    onSelectionChange,
    highlightedExcerpt,
    selectionToRestore,
    onBackToSimilarity,
}: DocumentPaneProps) => {
    const {
        id: docId,
        anchor,
        search,
        updateAnchor: onAnchorChange,
        updateSearch: onSearchChange,
    } = useReaderPaneUrlState(role);
    const location = useLocation();
    const debouncedSearch = useDebouncedValue(search.trim(), 300);
    const testimonyQuery = useTestimonyData(docId);
    const refetchTestimony = testimonyQuery.refetch;
    const metadataQuery = useTestimonyMetadata(docId);
    const searchQuery = useTestimonySearch(docId, debouncedSearch);
    const [isSwitchingDocument, setIsSwitchingDocument] = useState(true);
    const isDocumentLoading =
        Boolean(docId) &&
        (isSwitchingDocument ||
            testimonyQuery.isPending ||
            testimonyQuery.isFetching);
    const hasCurrentSearch =
        Boolean(debouncedSearch) && search.trim() === debouncedSearch;
    const testimonyName = metadataQuery.data?.Bio.FullName;
    const { target } = parseReaderUrl(new URLSearchParams(location.search));
    const showTargetPicker = role === 'source' && !target.id;
    const textRef = useRef<HTMLDivElement>(null);
    const [selection, clearSelection, restoreSelection] =
        useTextSelection(textRef);
    const previousDocumentId = useRef(docId);
    const searchOccurrenceKey = `${docId}\u0000${debouncedSearch}`;
    const [searchOccurrenceState, setSearchOccurrenceState] = useState<{
        key: string;
        index: number | null;
    }>({ key: '', index: null });
    const searchOccurrences = useMemo(
        () =>
            hasCurrentSearch && searchQuery.isSuccess
                ? searchQuery.data.hits.flatMap((hit, hitIndex) =>
                      hit.ranges.map((range) => ({
                          hitIndex,
                          idx: hit.idx,
                          anchor: hit.anchor,
                          range,
                      })),
                  )
                : [],
        [hasCurrentSearch, searchQuery.data, searchQuery.isSuccess],
    );
    const currentSearchOccurrenceIndex =
        searchOccurrenceState.key === searchOccurrenceKey
            ? searchOccurrenceState.index
            : null;
    const matchingSearchOccurrenceIndex = searchOccurrences.findIndex(
        (occurrence) => occurrence.anchor === anchor,
    );
    const effectiveSearchOccurrenceIndex =
        currentSearchOccurrenceIndex ??
        (searchOccurrences.length > 0
            ? matchingSearchOccurrenceIndex >= 0
                ? matchingSearchOccurrenceIndex
                : 0
            : null);
    const currentSearchOccurrence =
        effectiveSearchOccurrenceIndex === null
            ? undefined
            : searchOccurrences[effectiveSearchOccurrenceIndex];
    const navigateSearchOccurrence = useCallback(
        (direction: -1 | 1) => {
            if (searchOccurrences.length === 0) {
                return;
            }
            const currentIndex = effectiveSearchOccurrenceIndex ?? 0;
            const nextIndex =
                (currentIndex + direction + searchOccurrences.length) %
                searchOccurrences.length;
            setSearchOccurrenceState({
                key: searchOccurrenceKey,
                index: nextIndex,
            });
            onAnchorChange(searchOccurrences[nextIndex].anchor);
        },
        [
            effectiveSearchOccurrenceIndex,
            onAnchorChange,
            searchOccurrenceKey,
            searchOccurrences,
        ],
    );
    const selectSearchHit = useCallback(
        (hitIndex: number) => {
            const occurrenceIndex = searchOccurrences.findIndex(
                (occurrence) => occurrence.hitIndex === hitIndex,
            );
            setSearchOccurrenceState({
                key: searchOccurrenceKey,
                index: occurrenceIndex >= 0 ? occurrenceIndex : null,
            });
        },
        [searchOccurrenceKey, searchOccurrences],
    );
    useEffect(() => {
        if (!docId) {
            return;
        }

        let isCurrentDocument = true;
        refetchTestimony().then(() => {
            if (isCurrentDocument) {
                setIsSwitchingDocument(false);
            }
        });

        return () => {
            isCurrentDocument = false;
        };
    }, [docId, refetchTestimony]);
    useEffect(() => {
        if (previousDocumentId.current !== docId) {
            previousDocumentId.current = docId;
            clearSelection();
            onSelectionChange?.('', [], []);
            return;
        }
        onSelectionChange?.(
            selection.text,
            selection.keywords,
            selection.entityIds,
        );
    }, [clearSelection, docId, onSelectionChange, selection]);
    useEffect(() => {
        if (selectionToRestore) {
            restoreSelection(selectionToRestore.text);
        }
    }, [restoreSelection, selectionToRestore]);

    return (
        <section
            className="flex min-w-0 flex-col lg:h-full lg:min-h-0"
            aria-label={`${role} document ${docId}`}
            aria-busy={isDocumentLoading}
        >
            <SearchResultsPopover
                hasCurrentSearch={hasCurrentSearch}
                isPending={searchQuery.isPending}
                error={searchQuery.isError ? searchQuery.error : null}
                result={searchQuery.isSuccess ? searchQuery.data : null}
                onAnchorChange={onAnchorChange}
                onHitSelect={selectSearchHit}
            >
                <DocumentPaneHeader
                    title={testimonyName}
                    documentId={docId}
                    role={role}
                    browseSearch={location.search}
                    anchor={anchor}
                    search={search}
                    onSearchChange={onSearchChange}
                    searchOccurrenceCount={searchOccurrences.length}
                    currentSearchOccurrence={effectiveSearchOccurrenceIndex}
                    onPreviousSearchOccurrence={() =>
                        navigateSearchOccurrence(-1)
                    }
                    onNextSearchOccurrence={() => navigateSearchOccurrence(1)}
                    showTargetPicker={showTargetPicker}
                />
            </SearchResultsPopover>
            {isDocumentLoading && (
                <p role="status" className="flex items-center gap-2 py-2">
                    <FontAwesomeIcon icon={faSpinner} spin aria-hidden="true" />
                    Loading testimony...
                </p>
            )}
            {testimonyQuery.isError && (
                <p role="alert" className="text-red-700">
                    Could not load testimony: {testimonyQuery.error.message}
                </p>
            )}
            {testimonyQuery.isSuccess &&
                !isSwitchingDocument &&
                !testimonyQuery.isFetching && (
                    <div className="lg:min-h-0 lg:flex-1">
                        <TestimonyDocument
                            data={testimonyQuery.data}
                            anchor={anchor}
                            role={role}
                            searchHits={
                                hasCurrentSearch && searchQuery.isSuccess
                                    ? searchQuery.data.hits
                                    : undefined
                            }
                            currentSearchOccurrence={
                                currentSearchOccurrence
                                    ? {
                                          idx: currentSearchOccurrence.idx,
                                          range: currentSearchOccurrence.range,
                                      }
                                    : undefined
                            }
                            highlightedExcerpt={highlightedExcerpt}
                            onAnchorChange={onAnchorChange}
                            textRef={textRef}
                            onBackToSimilarity={onBackToSimilarity}
                        />
                    </div>
                )}
        </section>
    );
};
