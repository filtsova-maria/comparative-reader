import { faBookmark as faRegularBookmark } from '@fortawesome/free-regular-svg-icons';
import {
    faBookmark as faSolidBookmark,
    faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useEffect, useRef, useState } from 'react';
import {
    BOOKMARK_COLORS,
    DEFAULT_BOOKMARK_COLOR,
    useBookmarks,
} from '../hooks/useBookmarks';

interface BookmarkToggleProps {
    documentId: string;
    title: string;
    anchor?: number;
    search?: string;
    compact?: boolean;
    showRemoveButton?: boolean;
}

export const BookmarkToggle = ({
    documentId,
    title,
    anchor = 0,
    search = '',
    compact = false,
    showRemoveButton = false,
}: BookmarkToggleProps) => {
    const { bookmarks, toggleBookmark, removeBookmark, updateBookmarkColor } =
        useBookmarks();
    const [isPaletteOpen, setIsPaletteOpen] = useState(false);
    const paletteRef = useRef<HTMLDivElement>(null);
    const bookmark = bookmarks.find(
        (bookmark) => bookmark.documentId === documentId,
    );
    const isBookmarked = bookmark !== undefined;
    const label = isBookmarked ? `Pick color` : `Bookmark ${title}`;

    useEffect(() => {
        if (!isPaletteOpen) {
            return;
        }
        const closeOnOutsidePointer = (event: PointerEvent) => {
            if (
                event.target instanceof Node &&
                !paletteRef.current?.contains(event.target)
            ) {
                setIsPaletteOpen(false);
            }
        };
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                setIsPaletteOpen(false);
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
    }, [isPaletteOpen]);

    return (
        <div ref={paletteRef} className="relative flex shrink-0 items-center">
            <button
                type="button"
                aria-label={label}
                aria-pressed={isBookmarked}
                aria-haspopup={isBookmarked ? 'true' : undefined}
                aria-expanded={isBookmarked ? isPaletteOpen : undefined}
                title={label}
                onClick={() => {
                    if (isBookmarked) {
                        setIsPaletteOpen((open) => !open);
                    } else {
                        toggleBookmark({
                            documentId,
                            title,
                            anchor,
                            search,
                            color: DEFAULT_BOOKMARK_COLOR,
                        });
                    }
                }}
                className={`grid shrink-0 place-items-center rounded text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500 ${
                    compact ? 'h-7 w-7' : 'h-8 w-8'
                }`}
            >
                <FontAwesomeIcon
                    icon={isBookmarked ? faSolidBookmark : faRegularBookmark}
                    aria-hidden="true"
                    className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'}
                    style={{
                        color: bookmark
                            ? BOOKMARK_COLORS.find(
                                  (color) => color.value === bookmark.color,
                              )?.hex
                            : undefined,
                    }}
                />
            </button>
            {showRemoveButton && isBookmarked && (
                <button
                    type="button"
                    aria-label={`Remove bookmark for ${title}`}
                    title="Remove bookmark"
                    onClick={() => {
                        setIsPaletteOpen(false);
                        removeBookmark(documentId);
                    }}
                    className={`grid shrink-0 place-items-center rounded text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500 ${
                        compact ? 'h-7 w-7' : 'h-8 w-8'
                    }`}
                >
                    <FontAwesomeIcon
                        icon={faXmark}
                        aria-hidden="true"
                        className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'}
                    />
                </button>
            )}
            {isPaletteOpen && bookmark && (
                <div
                    role="group"
                    aria-label={`Bookmark color for ${title}`}
                    className="absolute right-0 top-full z-50 mt-1 flex gap-1 rounded-md border border-gray-300 bg-white p-2 shadow-lg"
                >
                    {BOOKMARK_COLORS.map((color) => (
                        <button
                            key={color.value}
                            type="button"
                            aria-label={color.name}
                            aria-pressed={bookmark.color === color.value}
                            title={color.name}
                            onClick={() => {
                                updateBookmarkColor(documentId, color.value);
                                setIsPaletteOpen(false);
                            }}
                            className="grid h-7 w-7 place-items-center rounded-full border border-gray-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500"
                        >
                            <span
                                aria-hidden="true"
                                className="h-4 w-4 rounded-full"
                                style={{ backgroundColor: color.hex }}
                            />
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};
