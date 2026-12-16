import { describe, expect, it } from 'vitest';
import {
    nextSearchOccurrenceIndex,
    resolveSearchOccurrenceIndex,
    type SearchOccurrence,
} from './useSearchOccurrences';

const occurrences: SearchOccurrence[] = [
    { hitIndex: 0, idx: 3, anchor: 30, range: { start: 0, end: 4 } },
    { hitIndex: 0, idx: 3, anchor: 30, range: { start: 8, end: 12 } },
    { hitIndex: 1, idx: 8, anchor: 80, range: { start: 2, end: 6 } },
];

describe('resolveSearchOccurrenceIndex', () => {
    it('prefers the selected occurrence for the current search', () => {
        expect(
            resolveSearchOccurrenceIndex(
                { key: 'doc\u0000query', index: 1 },
                'doc\u0000query',
                occurrences,
                80,
            ),
        ).toBe(1);
    });

    it('falls back to the occurrence at the anchor for a different search', () => {
        expect(
            resolveSearchOccurrenceIndex(
                { key: 'old\u0000query', index: 1 },
                'doc\u0000query',
                occurrences,
                80,
            ),
        ).toBe(2);
    });

    it('defaults to the first occurrence or null when there is no match', () => {
        expect(
            resolveSearchOccurrenceIndex(
                { key: '', index: null },
                'doc\u0000query',
                occurrences,
                999,
            ),
        ).toBe(0);
        expect(
            resolveSearchOccurrenceIndex(
                { key: '', index: null },
                'doc\u0000query',
                [],
                999,
            ),
        ).toBeNull();
    });

    it('ignores a saved occurrence index that no longer exists', () => {
        expect(
            resolveSearchOccurrenceIndex(
                { key: 'doc\u0000query', index: 4 },
                'doc\u0000query',
                occurrences,
                80,
            ),
        ).toBe(2);
    });
});

describe('nextSearchOccurrenceIndex', () => {
    it('wraps in both directions and returns null for an empty list', () => {
        expect(nextSearchOccurrenceIndex(0, 3, -1)).toBe(2);
        expect(nextSearchOccurrenceIndex(2, 3, 1)).toBe(0);
        expect(nextSearchOccurrenceIndex(null, 0, 1)).toBeNull();
    });
});
