import { useCallback, useMemo, useState } from 'react';
import { useTestimonySearch } from '../api/queries';
import type { Range } from '../api/types';

export interface SearchOccurrence {
    hitIndex: number;
    idx: number;
    anchor: number;
    range: Range;
}

interface SearchOccurrenceState {
    key: string;
    index: number | null;
}

export function resolveSearchOccurrenceIndex(
    state: SearchOccurrenceState,
    currentKey: string,
    occurrences: SearchOccurrence[],
    anchor: number,
): number | null {
    if (
        state.key === currentKey &&
        state.index !== null &&
        state.index >= 0 &&
        state.index < occurrences.length
    ) {
        return state.index;
    }

    if (occurrences.length === 0) {
        return null;
    }

    const matchingIndex = occurrences.findIndex(
        (occurrence) => occurrence.anchor === anchor,
    );
    return matchingIndex >= 0 ? matchingIndex : 0;
}

export function nextSearchOccurrenceIndex(
    currentIndex: number | null,
    occurrenceCount: number,
    direction: -1 | 1,
): number | null {
    if (occurrenceCount === 0) {
        return null;
    }

    return (
        ((currentIndex ?? 0) + direction + occurrenceCount) % occurrenceCount
    );
}

export function useSearchOccurrences(
    docId: string,
    debouncedSearch: string,
    anchor: number,
    onAnchorChange: (anchor: number) => void,
) {
    const searchQuery = useTestimonySearch(docId, debouncedSearch);
    const searchOccurrenceKey = `${docId}\u0000${debouncedSearch}`;
    const [searchOccurrenceState, setSearchOccurrenceState] =
        useState<SearchOccurrenceState>({ key: '', index: null });
    const searchOccurrences = useMemo(
        () =>
            searchQuery.isSuccess
                ? searchQuery.data.hits.flatMap((hit, hitIndex) =>
                      hit.ranges.map((range) => ({
                          hitIndex,
                          idx: hit.idx,
                          anchor: hit.anchor,
                          range,
                      })),
                  )
                : [],
        [searchQuery.data, searchQuery.isSuccess],
    );
    const currentSearchOccurrenceIndex = resolveSearchOccurrenceIndex(
        searchOccurrenceState,
        searchOccurrenceKey,
        searchOccurrences,
        anchor,
    );
    const currentSearchOccurrence =
        currentSearchOccurrenceIndex === null
            ? undefined
            : searchOccurrences[currentSearchOccurrenceIndex];

    const navigateSearchOccurrence = useCallback(
        (direction: -1 | 1) => {
            const nextIndex = nextSearchOccurrenceIndex(
                currentSearchOccurrenceIndex,
                searchOccurrences.length,
                direction,
            );
            if (nextIndex === null) {
                return;
            }

            setSearchOccurrenceState({
                key: searchOccurrenceKey,
                index: nextIndex,
            });
            onAnchorChange(searchOccurrences[nextIndex].anchor);
        },
        [
            currentSearchOccurrenceIndex,
            onAnchorChange,
            searchOccurrenceKey,
            searchOccurrences,
        ],
    );

    const selectSearchHit = useCallback(
        (hitIndex: number) => {
            const occurrenceIndex = searchOccurrences.findIndex(
                (occurrence) => occurrence.hitIndex === hitIndex,
            );
            setSearchOccurrenceState({
                key: searchOccurrenceKey,
                index: occurrenceIndex >= 0 ? occurrenceIndex : null,
            });
        },
        [searchOccurrenceKey, searchOccurrences],
    );

    return {
        searchQuery,
        searchOccurrences,
        currentSearchOccurrenceIndex,
        currentSearchOccurrence,
        navigateSearchOccurrence,
        selectSearchHit,
    };
}
