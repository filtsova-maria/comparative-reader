import { describe, expect, it, vi } from 'vitest';
import {
    MAX_SELECTION_CHARS,
    normalizeSelection,
    replaceSelectionRange,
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

describe('replaceSelectionRange', () => {
    it('replaces the browser selection with the expanded sentence range', () => {
        const selection = {
            removeAllRanges: vi.fn(),
            addRange: vi.fn(),
        };
        const range = {} as Range;

        replaceSelectionRange(selection, range);

        expect(selection.removeAllRanges).toHaveBeenCalledOnce();
        expect(selection.addRange).toHaveBeenCalledWith(range);
    });
});
