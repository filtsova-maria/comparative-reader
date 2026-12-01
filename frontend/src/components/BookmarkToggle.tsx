import { faBookmark as faRegularBookmark } from '@fortawesome/free-regular-svg-icons';
import { faBookmark as faSolidBookmark } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useBookmarks } from '../hooks/useBookmarks';

interface BookmarkToggleProps {
    documentId: string;
    title: string;
    anchor?: number;
    search?: string;
    compact?: boolean;
}

export const BookmarkToggle = ({
    documentId,
    title,
    anchor = 0,
    search = '',
    compact = false,
}: BookmarkToggleProps) => {
    const { bookmarks, toggleBookmark } = useBookmarks();
    const isBookmarked = bookmarks.some(
        (bookmark) => bookmark.documentId === documentId,
    );
    const label = isBookmarked ? `Unbookmark ${title}` : `Bookmark ${title}`;

    return (
        <button
            type="button"
            aria-label={label}
            aria-pressed={isBookmarked}
            title={label}
            onClick={() =>
                toggleBookmark({ documentId, title, anchor, search })
            }
            className={`grid shrink-0 place-items-center rounded text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500 ${
                compact ? 'h-7 w-7' : 'h-8 w-8'
            }`}
        >
            <FontAwesomeIcon
                icon={isBookmarked ? faSolidBookmark : faRegularBookmark}
                aria-hidden="true"
                className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'}
            />
        </button>
    );
};
