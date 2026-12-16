import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
    type PropsWithChildren,
} from 'react';

export const BOOKMARK_COLORS = [
    { name: 'Grey', value: 'grey', hex: '#555555' },
    { name: 'Yellow', value: 'yellow', hex: '#ffb000' },
    { name: 'Orange', value: 'orange', hex: '#fe6100' },
    { name: 'Red', value: 'red', hex: '#dc267f' },
    { name: 'Blue', value: 'blue', hex: '#648fff' },
] as const;

export type BookmarkColor = (typeof BOOKMARK_COLORS)[number]['value'];
export const DEFAULT_BOOKMARK_COLOR: BookmarkColor = 'grey';

export interface Bookmark {
    documentId: string;
    title: string;
    anchor: number;
    search: string;
    color: BookmarkColor;
}

interface BookmarkContextValue {
    bookmarks: Bookmark[];
    toggleBookmark: (bookmark: Bookmark) => void;
    removeBookmark: (documentId: string) => void;
    updateBookmarkColor: (documentId: string, color: BookmarkColor) => void;
    updateBookmarkState: (
        documentId: string,
        anchor: number,
        search: string,
    ) => void;
}

const STORAGE_KEY = 'comparative-reader-bookmarks';
const BookmarkContext = createContext<BookmarkContextValue | null>(null);

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

export function parseBookmarks(stored: string | null): Bookmark[] {
    if (!stored) {
        return [];
    }

    try {
        const parsed: unknown = JSON.parse(stored);
        if (!Array.isArray(parsed)) {
            return [];
        }
        return parsed.flatMap((value) => {
            if (
                !isRecord(value) ||
                typeof value.documentId !== 'string' ||
                typeof value.title !== 'string'
            ) {
                return [];
            }

            return [
                {
                    documentId: value.documentId,
                    title: value.title,
                    anchor:
                        typeof value.anchor === 'number' &&
                        Number.isSafeInteger(value.anchor) &&
                        value.anchor >= 0
                            ? value.anchor
                            : 0,
                    search:
                        typeof value.search === 'string' ? value.search : '',
                    color: isBookmarkColor(value.color)
                        ? value.color
                        : DEFAULT_BOOKMARK_COLOR,
                },
            ];
        });
    } catch (error) {
        console.error('Could not parse saved bookmarks.', error);
        return [];
    }
}

function isBookmarkColor(value: unknown): value is BookmarkColor {
    return BOOKMARK_COLORS.some((color) => color.value === value);
}

function readBookmarks(): Bookmark[] {
    try {
        return parseBookmarks(localStorage.getItem(STORAGE_KEY));
    } catch (error) {
        console.error('Could not access saved bookmarks.', error);
        return [];
    }
}

export function BookmarkProvider({ children }: PropsWithChildren) {
    const [bookmarks, setBookmarks] = useState(readBookmarks);

    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(bookmarks));
        } catch (error) {
            console.error('Could not save bookmarks.', error);
        }
    }, [bookmarks]);

    const toggleBookmark = useCallback((bookmark: Bookmark) => {
        setBookmarks((current) =>
            current.some((item) => item.documentId === bookmark.documentId)
                ? current.filter(
                      (item) => item.documentId !== bookmark.documentId,
                  )
                : [...current, bookmark],
        );
    }, []);

    const removeBookmark = useCallback((documentId: string) => {
        setBookmarks((current) =>
            current.filter((bookmark) => bookmark.documentId !== documentId),
        );
    }, []);

    const updateBookmarkColor = useCallback(
        (documentId: string, color: BookmarkColor) => {
            setBookmarks((current) =>
                current.map((bookmark) =>
                    bookmark.documentId === documentId
                        ? { ...bookmark, color }
                        : bookmark,
                ),
            );
        },
        [],
    );

    const updateBookmarkState = useCallback(
        (documentId: string, anchor: number, search: string) => {
            setBookmarks((current) =>
                current.map((bookmark) =>
                    bookmark.documentId === documentId &&
                    (bookmark.anchor !== anchor || bookmark.search !== search)
                        ? { ...bookmark, anchor, search }
                        : bookmark,
                ),
            );
        },
        [],
    );

    return (
        <BookmarkContext.Provider
            value={{
                bookmarks,
                toggleBookmark,
                removeBookmark,
                updateBookmarkColor,
                updateBookmarkState,
            }}
        >
            {children}
        </BookmarkContext.Provider>
    );
}

export function useBookmarks(): BookmarkContextValue {
    const value = useContext(BookmarkContext);
    if (!value) {
        throw new Error('useBookmarks must be used within BookmarkProvider.');
    }
    return value;
}
