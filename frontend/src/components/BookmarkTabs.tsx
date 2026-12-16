import { useEffect, useRef, useState } from 'react';
import { useBookmarks, type Bookmark } from '../hooks/useBookmarks';
import { BookmarkToggle } from './BookmarkToggle';

interface BookmarkTabsProps {
    sourceDocumentId: string;
    activeDocumentId: string;
    isActiveDocumentRendered: boolean;
    onOpen: (bookmark: Bookmark) => void;
}

function bookmarkLabel(title: string, documentId: string): string {
    return title && title !== documentId
        ? `${title} ${documentId}`
        : documentId;
}

export const BookmarkTabs = ({
    sourceDocumentId,
    activeDocumentId,
    isActiveDocumentRendered,
    onOpen,
}: BookmarkTabsProps) => {
    const { bookmarks } = useBookmarks();
    const [isMoreOpen, setIsMoreOpen] = useState(false);
    const moreRef = useRef<HTMLDivElement>(null);
    const availableBookmarks = bookmarks.filter(
        (bookmark) =>
            bookmark.documentId !== sourceDocumentId &&
            (bookmark.documentId !== activeDocumentId ||
                !isActiveDocumentRendered),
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
                            className="flex h-full min-w-0 max-w-64 flex-1 items-center rounded-b border border-gray-300 bg-white"
                        >
                            <button
                                type="button"
                                onClick={() => onOpen(bookmark)}
                                className="min-w-0 flex-1 truncate px-3 text-left text-xs hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500"
                                aria-label={bookmarkLabel(
                                    bookmark.title,
                                    bookmark.documentId,
                                )}
                                title={bookmarkLabel(
                                    bookmark.title,
                                    bookmark.documentId,
                                )}
                            >
                                <span className="block truncate">
                                    {bookmarkLabel(
                                        bookmark.title,
                                        bookmark.documentId,
                                    )}
                                </span>
                            </button>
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
                                            className="flex items-center rounded hover:bg-gray-50"
                                        >
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    onOpen(bookmark);
                                                    setIsMoreOpen(false);
                                                }}
                                                className="min-w-0 flex-1 truncate px-3 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500"
                                            >
                                                {bookmarkLabel(
                                                    bookmark.title,
                                                    bookmark.documentId,
                                                )}
                                            </button>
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
