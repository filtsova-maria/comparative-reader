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
import { useEffect, useRef, useState } from 'react';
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
}

export const DocumentPane = ({
    role,
    onSelectionChange,
    highlightedExcerpt,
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
    const [selection, clearSelection] = useTextSelection(textRef);
    const previousDocumentId = useRef(docId);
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
            >
                <DocumentPaneHeader
                    title={testimonyName}
                    documentId={docId}
                    role={role}
                    browseSearch={location.search}
                    anchor={anchor}
                    search={search}
                    onSearchChange={onSearchChange}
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
                    <div ref={textRef} className="lg:min-h-0 lg:flex-1">
                        <TestimonyDocument
                            data={testimonyQuery.data}
                            anchor={anchor}
                            role={role}
                            searchHits={
                                hasCurrentSearch && searchQuery.isSuccess
                                    ? searchQuery.data.hits
                                    : undefined
                            }
                            highlightedExcerpt={highlightedExcerpt}
                            onAnchorChange={onAnchorChange}
                        />
                    </div>
                )}
        </section>
    );
};
