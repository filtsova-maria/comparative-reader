import { useCallback, useEffect, useRef, useState } from 'react';
import type { DocumentLayout } from './documentModel';

interface DocumentPosition {
    tape: number;
    seconds: number;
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
    const pendingAnchorRef = useRef<number | null>(null);
    const anchorSyncTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
        null,
    );
    const [currentPosition, setCurrentPosition] =
        useState<DocumentPosition | null>(() => {
            const firstWord = layout.words[0];
            return firstWord
                ? { tape: firstWord.tape, seconds: firstWord.seconds }
                : null;
        });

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
                if (pendingAnchor !== null) {
                    onAnchorChange(pendingAnchor);
                }
            }, ANCHOR_SYNC_DEBOUNCE_MS);
        },
        [onAnchorChange],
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

            setCurrentPosition((current) =>
                current?.tape === word.tape && current.seconds === word.seconds
                    ? current
                    : { tape: word.tape, seconds: word.seconds },
            );
        },
        [layout, scheduleAnchorSync],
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
            setCurrentPosition(null);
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

        const word = wordElements[anchor];
        if (word) {
            const containerRect = container.getBoundingClientRect();
            const wordRect = word.getBoundingClientRect();
            const isVisible =
                wordRect.bottom > containerRect.top &&
                wordRect.top < containerRect.bottom;
            if (!isVisible) {
                cancelPendingAnchorSync();
                const wordCenter =
                    wordRect.top - containerRect.top + wordRect.height / 2;
                const previousScrollTop = container.scrollTop;
                const nextScrollTop = Math.max(
                    0,
                    previousScrollTop + wordCenter - container.clientHeight / 2,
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
        updatePosition(false);
    }, [anchor, cancelPendingAnchorSync, layout, updatePosition]);

    return {
        containerRef,
        currentPosition,
        updateCurrentPosition,
    };
}
