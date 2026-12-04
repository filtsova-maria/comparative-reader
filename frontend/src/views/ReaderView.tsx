import { useCallback, useEffect, useState } from 'react';
import { faRightLeft } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { DocumentPane } from '../components/DocumentPane';
import { BookmarkTabs } from '../components/BookmarkTabs';
import { SimilarExcerptsPanel } from '../components/SimilarExcerptsPanel';
import { ToastProvider } from '../components/Toast';
import type { SimilarSegmentHit } from '../api/types';
import {
    BookmarkProvider,
    useBookmarks,
    type Bookmark,
} from '../hooks/useBookmarks';
import type { SelectionKeyword } from '../hooks/useTextSelection';
import {
    ReaderUrlStateProvider,
    useReaderUrlState,
} from '../hooks/useReaderUrlState';
import type { ReaderRole } from '../readerUrl';

interface SimilaritySelection {
    role: ReaderRole;
    documentId: string;
    text: string;
    keywords: SelectionKeyword[];
    entityIds: string[];
}

const ReaderContent = () => {
    const {
        state: { source, target },
        openTarget,
        swapDocuments,
    } = useReaderUrlState();
    const { updateBookmarkState } = useBookmarks();
    const [similaritySelection, setSimilaritySelection] =
        useState<SimilaritySelection | null>(null);
    const [highlightedExcerpt, setHighlightedExcerpt] =
        useState<SimilarSegmentHit | null>(null);

    useEffect(() => {
        if (target.id) {
            updateBookmarkState(target.id, target.anchor, target.search);
        }
    }, [target.id, target.anchor, target.search, updateBookmarkState]);

    const handleSourceSelection = useCallback(
        (text: string, keywords: SelectionKeyword[], entityIds: string[]) => {
            if (text) {
                setSimilaritySelection({
                    role: 'source',
                    documentId: source.id,
                    text,
                    keywords,
                    entityIds,
                });
            } else {
                setSimilaritySelection((current) =>
                    current?.role === 'source' ? null : current,
                );
            }
        },
        [source.id],
    );
    const handleTargetSelection = useCallback(
        (text: string, keywords: SelectionKeyword[], entityIds: string[]) => {
            if (text) {
                setSimilaritySelection({
                    role: 'target',
                    documentId: target.id,
                    text,
                    keywords,
                    entityIds,
                });
            } else {
                setSimilaritySelection((current) =>
                    current?.role === 'target' ? null : current,
                );
            }
        },
        [target.id],
    );
    const handleOpenSimilar = useCallback(
        (hit: SimilarSegmentHit) => {
            setSimilaritySelection(null);
            setHighlightedExcerpt(hit);
            openTarget(hit.document_id, hit.anchor);
        },
        [openTarget],
    );
    const handleCloseSimilar = useCallback(
        () => setSimilaritySelection(null),
        [],
    );
    const handleOpenBookmark = useCallback(
        (bookmark: Bookmark) => {
            setSimilaritySelection(null);
            setHighlightedExcerpt(null);
            openTarget(bookmark.documentId, bookmark.anchor, bookmark.search);
        },
        [openTarget],
    );
    const handleSwapDocuments = useCallback(() => {
        setSimilaritySelection(null);
        setHighlightedExcerpt(null);
        if (source.id) {
            updateBookmarkState(source.id, source.anchor, source.search);
        }
        if (target.id) {
            updateBookmarkState(target.id, target.anchor, target.search);
        }
        swapDocuments();
    }, [
        source.anchor,
        source.id,
        source.search,
        swapDocuments,
        target.anchor,
        target.id,
        target.search,
        updateBookmarkState,
    ]);

    const showingTargetDocument = Boolean(target.id && !similaritySelection);

    return (
        <>
            <BookmarkTabs
                sourceDocumentId={source.id}
                activeDocumentId={target.id}
                onOpen={handleOpenBookmark}
            />
            <div className="mx-auto max-w-screen-2xl px-4 pb-6 lg:h-[calc(100vh-3.25rem)]">
                <div
                    className={
                        showingTargetDocument
                            ? 'grid grid-cols-1 gap-4 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_2rem_minmax(0,1fr)]'
                            : target.id || similaritySelection
                              ? 'grid gap-6 lg:h-full lg:min-h-0 lg:grid-cols-2'
                              : 'mx-auto grid w-full max-w-screen-md grid-cols-1 lg:h-full'
                    }
                >
                    <DocumentPane
                        key={`source-${source.id}`}
                        role="source"
                        onSelectionChange={handleSourceSelection}
                    />
                    {showingTargetDocument && (
                        <div className="grid place-items-center">
                            <button
                                type="button"
                                onClick={handleSwapDocuments}
                                aria-label="Swap source and target documents"
                                title="Swap source and target documents"
                                className="grid h-8 w-8 place-items-center rounded border border-gray-400 bg-white text-gray-600 shadow-sm hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500"
                            >
                                <FontAwesomeIcon
                                    icon={faRightLeft}
                                    aria-hidden="true"
                                />
                            </button>
                        </div>
                    )}
                    {target.id &&
                        (similaritySelection ? (
                            <SimilarExcerptsPanel
                                documentId={similaritySelection.documentId}
                                selection={similaritySelection.text}
                                keywords={similaritySelection.keywords}
                                entityIds={similaritySelection.entityIds}
                                onOpen={handleOpenSimilar}
                                onClose={handleCloseSimilar}
                            />
                        ) : (
                            <DocumentPane
                                key={`target-${target.id}`}
                                role="target"
                                onSelectionChange={handleTargetSelection}
                                highlightedExcerpt={
                                    highlightedExcerpt?.document_id ===
                                    target.id
                                        ? highlightedExcerpt
                                        : undefined
                                }
                            />
                        ))}
                    {!target.id && similaritySelection && (
                        <SimilarExcerptsPanel
                            documentId={similaritySelection.documentId}
                            selection={similaritySelection.text}
                            keywords={similaritySelection.keywords}
                            entityIds={similaritySelection.entityIds}
                            onOpen={handleOpenSimilar}
                            onClose={handleCloseSimilar}
                        />
                    )}
                </div>
            </div>
        </>
    );
};

export const ReaderView = () => (
    <ToastProvider>
        <BookmarkProvider>
            <ReaderUrlStateProvider>
                <ReaderContent />
            </ReaderUrlStateProvider>
        </BookmarkProvider>
    </ToastProvider>
);
