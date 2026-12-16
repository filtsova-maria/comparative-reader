import { useCallback, useEffect, useReducer, useState } from 'react';
import {
    faArrowLeft,
    faCircleQuestion,
    faRightLeft,
} from '@fortawesome/free-solid-svg-icons';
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
import {
    hasTutorialBeenShown,
    markTutorialShown,
    TutorialWindow,
} from '../components/TutorialWindow';
import { initialReaderViewMode, readerViewReducer } from './readerViewState';

const ReaderContent = () => {
    const {
        state: { source, target },
        openTarget,
        swapDocuments,
    } = useReaderUrlState();
    const { updateBookmarkState } = useBookmarks();
    const [viewMode, dispatch] = useReducer(
        readerViewReducer,
        initialReaderViewMode,
    );
    const [isTutorialOpen, setIsTutorialOpen] = useState(
        () => !hasTutorialBeenShown(),
    );
    const similaritySelection =
        viewMode.type === 'similarity' ? viewMode.selection : null;
    const selectionToRestore =
        viewMode.type === 'similarity'
            ? viewMode.selectionToRestore
            : undefined;

    useEffect(() => {
        if (target.id) {
            updateBookmarkState(target.id, target.anchor, target.search);
        }
    }, [target.id, target.anchor, target.search, updateBookmarkState]);
    useEffect(() => {
        if (isTutorialOpen) {
            markTutorialShown();
        }
    }, [isTutorialOpen]);

    const handleSourceSelection = useCallback(
        (text: string, keywords: SelectionKeyword[], entityIds: string[]) => {
            if (text) {
                dispatch({
                    type: 'selectionChanged',
                    selection: {
                        role: 'source',
                        documentId: source.id,
                        text,
                        keywords,
                        entityIds,
                    },
                });
            } else {
                dispatch({ type: 'selectionCleared', role: 'source' });
            }
        },
        [source.id],
    );
    const handleTargetSelection = useCallback(
        () => dispatch({ type: 'selectionCleared', role: 'target' }),
        [],
    );
    const handleOpenSimilar = useCallback(
        (hit: SimilarSegmentHit) => {
            dispatch({ type: 'openExcerpt', hit });
            openTarget(hit.document_id, hit.anchor);
        },
        [openTarget],
    );
    const handleCloseSimilar = useCallback(
        () => dispatch({ type: 'reset' }),
        [],
    );
    const handleBackToSimilarity = useCallback(
        () => dispatch({ type: 'returnToSimilarity' }),
        [],
    );
    const handleOpenBookmark = useCallback(
        (bookmark: Bookmark) => {
            dispatch({ type: 'reset' });
            openTarget(bookmark.documentId, bookmark.anchor, bookmark.search);
        },
        [openTarget],
    );
    const handleSwapDocuments = useCallback(() => {
        dispatch({ type: 'reset' });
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

    const canReturnToSimilarity =
        viewMode.type === 'viewingExcerpt' &&
        viewMode.hit.document_id === target.id &&
        viewMode.returnTo !== null;

    return (
        <>
            <button
                type="button"
                onClick={() => setIsTutorialOpen(true)}
                aria-label="Help"
                title="Help"
                className="fixed left-4 top-0 z-50 grid h-9 w-9 place-items-center rounded-b border border-gray-300 bg-white text-gray-600 shadow-sm hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500"
            >
                <FontAwesomeIcon
                    icon={faCircleQuestion}
                    aria-hidden="true"
                    className="h-4 w-4"
                />
            </button>
            <BookmarkTabs
                sourceDocumentId={source.id}
                activeDocumentId={target.id}
                isActiveDocumentRendered={!similaritySelection}
                onOpen={handleOpenBookmark}
            />
            <div className="mx-auto max-w-screen-2xl px-4 pb-6 lg:h-[calc(100vh-3.25rem)]">
                <div
                    className={
                        target.id
                            ? 'grid grid-cols-1 gap-4 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_2rem_minmax(0,1fr)]'
                            : similaritySelection
                              ? 'grid gap-6 lg:h-full lg:min-h-0 lg:grid-cols-2'
                              : 'mx-auto grid w-full max-w-screen-md grid-cols-1 lg:h-full'
                    }
                >
                    <DocumentPane
                        key={`source-${source.id}`}
                        role="source"
                        onSelectionChange={handleSourceSelection}
                        selectionToRestore={selectionToRestore}
                    />
                    {target.id && (
                        <div className="flex h-full flex-col items-center justify-center gap-2">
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
                            <button
                                type="button"
                                onClick={handleBackToSimilarity}
                                disabled={!canReturnToSimilarity}
                                aria-label="Back to similar excerpts"
                                title="Back to similar excerpts"
                                className="grid h-8 w-8 place-items-center rounded border border-gray-400 bg-white text-gray-600 shadow-sm hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white"
                            >
                                <FontAwesomeIcon
                                    icon={faArrowLeft}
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
                                    viewMode.type === 'viewingExcerpt' &&
                                    viewMode.hit.document_id === target.id
                                        ? viewMode.hit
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
            <TutorialWindow
                isOpen={isTutorialOpen}
                onClose={() => setIsTutorialOpen(false)}
            />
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
