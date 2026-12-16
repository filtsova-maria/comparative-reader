import { useCallback, useEffect, useRef, useState } from 'react';
import type { DocumentLayout } from './documentModel';

interface DocumentPosition {
    tape: number;
    seconds: number;
}

interface PositionSnapshot {
    layout: DocumentLayout;
    anchor: number;
    position: DocumentPosition | null;
}

interface UseDocumentPositionProps {
    layout: DocumentLayout;
    anchor: number;
    onAnchorChange: (anchor: number) => void;
}

const ANCHOR_SYNC_DEBOUNCE_MS = 200;

export function useDocumentPosition({
    layout,
    anchor,
    onAnchorChange,
}: UseDocumentPositionProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const wordElementsRef = useRef<HTMLElement[]>([]);
    const scrollSourceRef = useRef<'user' | 'programmatic'>('user');
    const scrollFrameRef = useRef<number | null>(null);
    const lastWordIndexRef = useRef<number | null>(null);
    const userScrollAnchorRef = useRef<number | null>(null);
    const pendingAnchorRef = useRef<number | null>(null);
    const anchorSyncTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
        null,
    );
    const [positionSnapshot, setPositionSnapshot] = useState<PositionSnapshot>(
        () => {
            const word = layout.words[anchor] ?? layout.words[0];
            return {
                layout,
                anchor,
                position: word
                    ? { tape: word.tape, seconds: word.seconds }
                    : null,
            };
        },
    );
    const anchorWord = layout.words[anchor] ?? layout.words[0];
    const anchorPosition = anchorWord
        ? { tape: anchorWord.tape, seconds: anchorWord.seconds }
        : null;
    const currentPosition =
        positionSnapshot.layout === layout && positionSnapshot.anchor === anchor
            ? positionSnapshot.position
            : anchorPosition;

    const cancelPendingAnchorSync = useCallback(() => {
        if (anchorSyncTimeoutRef.current !== null) {
            clearTimeout(anchorSyncTimeoutRef.current);
            anchorSyncTimeoutRef.current = null;
        }
        pendingAnchorRef.current = null;
    }, []);
    const scheduleAnchorSync = useCallback(
        (wordIndex: number) => {
            pendingAnchorRef.current = wordIndex;
            if (anchorSyncTimeoutRef.current !== null) {
                clearTimeout(anchorSyncTimeoutRef.current);
            }
            anchorSyncTimeoutRef.current = setTimeout(() => {
                anchorSyncTimeoutRef.current = null;
                const pendingAnchor = pendingAnchorRef.current;
                pendingAnchorRef.current = null;
                if (pendingAnchor !== null && pendingAnchor !== anchor) {
                    userScrollAnchorRef.current = pendingAnchor;
                    onAnchorChange(pendingAnchor);
                }
            }, ANCHOR_SYNC_DEBOUNCE_MS);
        },
        [anchor, onAnchorChange],
    );

    const updatePosition = useCallback(
        (syncAnchor = true) => {
            const container = containerRef.current;
            const wordElements = wordElementsRef.current;
            if (
                !container ||
                wordElements.length === 0 ||
                wordElements.length !== layout.words.length
            ) {
                return;
            }

            const visibleTop = container.getBoundingClientRect().top;
            let low = 0;
            let high = wordElements.length;

            while (low < high) {
                const middle = Math.floor((low + high) / 2);
                if (
                    wordElements[middle].getBoundingClientRect().bottom <=
                    visibleTop
                ) {
                    low = middle + 1;
                } else {
                    high = middle;
                }
            }

            const wordIndex = Math.min(low, wordElements.length - 1);
            const word = layout.words[wordIndex];
            if (lastWordIndexRef.current !== wordIndex) {
                lastWordIndexRef.current = wordIndex;
                if (syncAnchor) {
                    scheduleAnchorSync(wordIndex);
                }
            }

            if (syncAnchor) {
                setPositionSnapshot((current) =>
                    current.layout === layout &&
                    current.anchor === anchor &&
                    current.position?.tape === word.tape &&
                    current.position.seconds === word.seconds
                        ? current
                        : {
                              layout,
                              anchor,
                              position: {
                                  tape: word.tape,
                                  seconds: word.seconds,
                              },
                          },
                );
            }
        },
        [anchor, layout, scheduleAnchorSync],
    );
    const updateCurrentPosition = useCallback(() => {
        if (scrollSourceRef.current === 'programmatic') {
            scrollSourceRef.current = 'user';
            return;
        }
        if (scrollFrameRef.current !== null) {
            return;
        }
        scrollFrameRef.current = requestAnimationFrame(() => {
            scrollFrameRef.current = null;
            updatePosition();
        });
    }, [updatePosition]);

    useEffect(
        () => () => {
            cancelPendingAnchorSync();
            if (scrollFrameRef.current !== null) {
                cancelAnimationFrame(scrollFrameRef.current);
            }
        },
        [cancelPendingAnchorSync],
    );

    useEffect(() => {
        const container = containerRef.current;
        if (!container) {
            return;
        }

        wordElementsRef.current = Array.from(
            container.querySelectorAll<HTMLElement>('[data-word-index]'),
        );
        if (wordElementsRef.current.length === 0) {
            cancelPendingAnchorSync();
            lastWordIndexRef.current = null;
        }
    }, [cancelPendingAnchorSync, layout]);

    useEffect(() => {
        const container = containerRef.current;
        const wordElements = wordElementsRef.current;
        cancelPendingAnchorSync();
        if (scrollFrameRef.current !== null) {
            cancelAnimationFrame(scrollFrameRef.current);
            scrollFrameRef.current = null;
        }
        if (!container || wordElements.length === 0) {
            return;
        }

        const isUserScrollAnchor = userScrollAnchorRef.current === anchor;
        userScrollAnchorRef.current = null;
        if (!isUserScrollAnchor) {
            const word = wordElements[anchor];
            if (word) {
                const containerRect = container.getBoundingClientRect();
                const wordRect = word.getBoundingClientRect();
                const offsetFromTop = wordRect.top - containerRect.top;
                if (Math.abs(offsetFromTop) > 1) {
                    cancelPendingAnchorSync();
                    const previousScrollTop = container.scrollTop;
                    const nextScrollTop = Math.max(
                        0,
                        previousScrollTop + offsetFromTop,
                    );
                    if (nextScrollTop !== previousScrollTop) {
                        scrollSourceRef.current = 'programmatic';
                        container.scrollTo({ top: nextScrollTop });
                        if (container.scrollTop === previousScrollTop) {
                            scrollSourceRef.current = 'user';
                        }
                    }
                }
            }
        }
        updatePosition(false);
    }, [anchor, cancelPendingAnchorSync, layout, updatePosition]);

    return {
        containerRef,
        currentPosition,
        updateCurrentPosition,
    };
}
