import { describe, expect, it } from 'vitest';
import { MAX_SELECTION_CHARS, normalizeSelection } from './useTextSelection';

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
