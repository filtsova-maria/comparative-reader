import { describe, expect, it } from 'vitest';
import type { TestimonySentence } from '../api/types';
import {
    MAX_SELECTION_CHARS,
    normalizeSelection,
    selectionMetadataForSegments,
} from './useTextSelection';

describe('normalizeSelection', () => {
    it('collapses whitespace across sentence spans', () => {
        expect(normalizeSelection('  We arrived\n\tat  dawn. ')).toBe(
            'We arrived at dawn.',
        );
    });

    it('ignores selections shorter than three characters', () => {
        expect(normalizeSelection(' a ')).toBe('');
    });

    it('caps selections at the backend limit', () => {
        expect(normalizeSelection('x'.repeat(5000))).toHaveLength(
            MAX_SELECTION_CHARS,
        );
    });
});

describe('selectionMetadataForSegments', () => {
    it('combines keywords and entity ids from selected segments', () => {
        const segments: Pick<
            TestimonySentence,
            'idx' | 'keywords' | 'entity_ids'
        >[] = [
            {
                idx: 4,
                keywords: [{ id: 1, label: 'First', weight: 1 }],
                entity_ids: ['ENTITY_A'],
            },
            {
                idx: 5,
                keywords: [
                    { id: 1, label: 'Updated', weight: 2 },
                    { id: 2, label: 'Second', weight: 1 },
                ],
                entity_ids: ['ENTITY_A', 'ENTITY_B'],
            },
        ];
        const segmentByIndex = new Map(
            segments.map((segment) => [segment.idx, segment]),
        );

        expect(
            selectionMetadataForSegments([4, 5, 999], segmentByIndex),
        ).toEqual({
            keywords: [
                { id: 1, label: 'Updated' },
                { id: 2, label: 'Second' },
            ],
            entityIds: ['ENTITY_A', 'ENTITY_B'],
        });
    });
});
