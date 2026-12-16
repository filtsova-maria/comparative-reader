import { useLocation } from 'react-router';
import { useTestimonyData, useTestimonyMetadata } from '../api/queries';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useReaderPaneUrlState } from '../hooks/useReaderUrlState';
import { useSearchOccurrences } from '../hooks/useSearchOccurrences';
import { parseReaderUrl, type ReaderRole } from '../readerUrl';
import { TestimonyDocument } from './TestimonyDocument';
import { DocumentPaneHeader } from './DocumentPaneHeader';
import { SearchResultsPopover } from './SearchResultsPopover';
import { useEffect, useRef } from 'react';
import type { SimilarSegmentHit, TestimonySentence } from '../api/types';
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
}

const EMPTY_TESTIMONY_SENTENCES: TestimonySentence[] = [];

export const DocumentPane = ({
    role,
    onSelectionChange,
    highlightedExcerpt,
    selectionToRestore,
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
    const metadataQuery = useTestimonyMetadata(docId);
    const isDocumentLoading = Boolean(docId) && testimonyQuery.isPending;
    const hasCurrentSearch =
        Boolean(debouncedSearch) && search.trim() === debouncedSearch;
    const testimonyName = metadataQuery.data?.Bio.FullName;
    const { target } = parseReaderUrl(new URLSearchParams(location.search));
    const showTargetPicker = role === 'source' && !target.id;
    const textRef = useRef<HTMLDivElement>(null);
    const [, , restoreSelection] = useTextSelection(textRef, {
        documentId: docId,
        onSelectionChange,
        segments: testimonyQuery.data?.sentences ?? EMPTY_TESTIMONY_SENTENCES,
    });
    const {
        searchQuery,
        searchOccurrences,
        currentSearchOccurrenceIndex,
        currentSearchOccurrence,
        navigateSearchOccurrence,
        selectSearchHit,
    } = useSearchOccurrences(docId, debouncedSearch, anchor, onAnchorChange);
    const visibleSearchOccurrences = hasCurrentSearch ? searchOccurrences : [];
    const visibleSearchOccurrenceIndex = hasCurrentSearch
        ? currentSearchOccurrenceIndex
        : null;
    const visibleSearchOccurrence = hasCurrentSearch
        ? currentSearchOccurrence
        : undefined;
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
                    searchOccurrenceCount={visibleSearchOccurrences.length}
                    currentSearchOccurrence={visibleSearchOccurrenceIndex}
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
            {testimonyQuery.isSuccess && (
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
                            visibleSearchOccurrence
                                ? {
                                      idx: visibleSearchOccurrence.idx,
                                      range: visibleSearchOccurrence.range,
                                  }
                                : undefined
                        }
                        highlightedExcerpt={highlightedExcerpt}
                        onAnchorChange={onAnchorChange}
                        textRef={textRef}
                    />
                </div>
            )}
        </section>
    );
};
