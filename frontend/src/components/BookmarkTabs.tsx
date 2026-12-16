import { useEffect, useRef, useState } from 'react';
import { useBookmarks, type Bookmark } from '../hooks/useBookmarks';
import { BookmarkToggle } from './BookmarkToggle';

interface BookmarkTabsProps {
    sourceDocumentId: string;
    activeDocumentId: string;
    onOpen: (bookmark: Bookmark) => void;
}

function bookmarkLabel(title: string, documentId: string): string {
    return title && title !== documentId
        ? `${title} ${documentId}`
        : documentId;
}

interface BookmarkNavigationButtonProps {
    bookmark: Bookmark;
    activeDocumentId: string;
    onOpen: (bookmark: Bookmark) => void;
    onNavigate?: () => void;
    compact?: boolean;
}

function BookmarkNavigationButton({
    bookmark,
    activeDocumentId,
    onOpen,
    onNavigate,
    compact = false,
}: BookmarkNavigationButtonProps) {
    const isOpen = bookmark.documentId === activeDocumentId;
    const label = bookmarkLabel(bookmark.title, bookmark.documentId);

    return (
        <button
            type="button"
            disabled={isOpen}
            aria-current={isOpen ? 'page' : undefined}
            aria-label={isOpen ? `${label} (open)` : label}
            title={isOpen ? `${label} (open)` : label}
            onClick={() => {
                onOpen(bookmark);
                onNavigate?.();
            }}
            className={
                compact
                    ? 'min-w-0 flex-1 truncate px-3 py-2 text-left text-sm text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500 disabled:cursor-default disabled:text-gray-500'
                    : `min-w-0 flex-1 truncate px-3 text-left text-xs text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500 ${
                          isOpen ? 'text-gray-500' : 'hover:bg-gray-50'
                      }`
            }
        >
            <span className="block min-w-0 truncate">{label}</span>
        </button>
    );
}

export const BookmarkTabs = ({
    sourceDocumentId,
    activeDocumentId,
    onOpen,
}: BookmarkTabsProps) => {
    const { bookmarks } = useBookmarks();
    const [isMoreOpen, setIsMoreOpen] = useState(false);
    const moreRef = useRef<HTMLDivElement>(null);
    const availableBookmarks = bookmarks.filter(
        (bookmark) =>
            bookmark.documentId !== sourceDocumentId ||
            bookmark.documentId === activeDocumentId,
    );
    const visibleBookmarks = availableBookmarks.slice(0, 3);
    const hasMore = availableBookmarks.length > 3;

    useEffect(() => {
        if (!isMoreOpen) {
            return;
        }
        const closeOnOutsidePointer = (event: PointerEvent) => {
            if (
                event.target instanceof Node &&
                !moreRef.current?.contains(event.target)
            ) {
                setIsMoreOpen(false);
            }
        };
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                setIsMoreOpen(false);
            }
        };
        document.addEventListener('pointerdown', closeOnOutsidePointer, true);
        document.addEventListener('keydown', closeOnEscape, true);
        return () => {
            document.removeEventListener(
                'pointerdown',
                closeOnOutsidePointer,
                true,
            );
            document.removeEventListener('keydown', closeOnEscape, true);
        };
    }, [isMoreOpen]);

    return (
        <nav
            aria-label="Bookmarked target documents"
            className="sticky top-0 z-40 mb-4 flex h-9 w-full min-w-0 items-end justify-end bg-white/95 px-4 backdrop-blur"
        >
            <div className="flex h-full w-full min-w-0 justify-end">
                <ul className="m-0 flex h-full min-w-0 max-w-full list-none p-0">
                    {visibleBookmarks.map((bookmark) => (
                        <li
                            key={bookmark.documentId}
                            className={`flex h-full min-w-0 max-w-64 flex-1 items-center rounded-b border border-gray-300 ${
                                bookmark.documentId === activeDocumentId
                                    ? 'bg-gray-100'
                                    : 'bg-white'
                            }`}
                        >
                            <BookmarkNavigationButton
                                bookmark={bookmark}
                                activeDocumentId={activeDocumentId}
                                onOpen={onOpen}
                            />
                            <BookmarkToggle
                                documentId={bookmark.documentId}
                                title={bookmark.title}
                                anchor={bookmark.anchor}
                                search={bookmark.search}
                                compact
                            />
                        </li>
                    ))}
                </ul>
                {hasMore && (
                    <div ref={moreRef} className="relative shrink-0">
                        <button
                            type="button"
                            aria-label="More bookmarked documents"
                            aria-expanded={isMoreOpen}
                            aria-controls="more-bookmarks-popover"
                            onClick={() => setIsMoreOpen((open) => !open)}
                            className="grid h-9 w-10 place-items-center rounded-b border border-gray-300 bg-white text-gray-600 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500"
                        >
                            ···
                        </button>
                        {isMoreOpen && (
                            <div
                                id="more-bookmarks-popover"
                                role="region"
                                aria-label="More bookmarks"
                                className="absolute right-0 top-full z-30 mt-1 max-h-[60vh] w-[min(22rem,calc(100vw-2rem))] overflow-y-auto rounded-md border border-gray-300 bg-white p-2 shadow-lg"
                            >
                                <ul className="m-0 list-none p-0">
                                    {availableBookmarks.map((bookmark) => (
                                        <li
                                            key={bookmark.documentId}
                                            className={`flex items-center rounded ${
                                                bookmark.documentId ===
                                                activeDocumentId
                                                    ? 'bg-gray-100'
                                                    : 'hover:bg-gray-50'
                                            }`}
                                        >
                                            <BookmarkNavigationButton
                                                bookmark={bookmark}
                                                activeDocumentId={
                                                    activeDocumentId
                                                }
                                                onOpen={onOpen}
                                                onNavigate={() =>
                                                    setIsMoreOpen(false)
                                                }
                                                compact
                                            />
                                            <BookmarkToggle
                                                documentId={bookmark.documentId}
                                                title={bookmark.title}
                                                anchor={bookmark.anchor}
                                                search={bookmark.search}
                                                compact
                                            />
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </nav>
    );
};
