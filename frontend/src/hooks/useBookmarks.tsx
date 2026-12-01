import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
    type PropsWithChildren,
} from 'react';

export interface Bookmark {
    documentId: string;
    title: string;
    anchor: number;
    search: string;
}

interface BookmarkContextValue {
    bookmarks: Bookmark[];
    toggleBookmark: (bookmark: Bookmark) => void;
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
                },
            ];
        });
    } catch (error) {
        console.error('Could not parse saved bookmarks.', error);
        return [];
    }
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
            value={{ bookmarks, toggleBookmark, updateBookmarkState }}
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
