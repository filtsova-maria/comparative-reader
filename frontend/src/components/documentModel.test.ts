import { describe, expect, it } from 'vitest';
import type { TestimonySentence } from '../api/types';
import {
    buildDocumentLayout,
    buildExcerptHighlights,
    formatTimecode,
} from './documentModel';

function sentence(
    idx: number,
    tape: number,
    text: string,
    start_tc: number,
    end_tc: number,
    word_start: number,
): TestimonySentence {
    return {
        idx,
        tape,
        word_start,
        start_char: 0,
        end_char: text.length,
        text,
        start_tc,
        end_tc,
        tc_source: 'interpolated',
        matched_ratio: 1,
        keywords: [],
        entity_ids: [],
    };
}

describe('buildDocumentLayout', () => {
    it('indexes words across sentences and interpolates word start times', () => {
        const layout = buildDocumentLayout([
            sentence(0, 1, 'One two', 10, 14, 0),
            sentence(1, 2, 'three', 50, 54, 2),
        ]);

        expect(
            layout.words.map(({ index, text, tape, seconds }) => [
                index,
                text,
                tape,
                seconds,
            ]),
        ).toEqual([
            [0, 'One', 1, 10],
            [1, 'two', 1, 12],
            [2, 'three', 2, 50],
        ]);
        expect(
            layout.segments.map(({ dividerBefore }) => dividerBefore),
        ).toEqual([false, true]);
    });

    it('preserves sentence whitespace when splitting words', () => {
        const text = '  word,\tthen  next ';
        const layout = buildDocumentLayout([sentence(0, 1, text, 0, 3, 0)]);
        const renderedText = layout.segments[0].parts
            .map((part) => (typeof part === 'string' ? part : part.text))
            .join('');

        expect(renderedText).toBe(text);
    });

    it('keeps sentence entity IDs in the rendered layout', () => {
        const layout = buildDocumentLayout([
            {
                ...sentence(0, 1, 'Berlin', 0, 1, 0),
                entity_ids: ['LOC_BERLIN'],
            },
        ]);

        expect(layout.segments[0].entityIds).toEqual(['LOC_BERLIN']);
    });
});

describe('formatTimecode', () => {
    it('formats seconds as minutes and seconds', () => {
        expect(formatTimecode(1829.9)).toBe('30:29');
        expect(formatTimecode(5)).toBe('00:05');
    });
});

describe('buildExcerptHighlights', () => {
    it('highlights a matching excerpt across sentence boundaries', () => {
        const sentences = [
            {
                ...sentence(0, 1, 'a 😀 home', 0, 1, 0),
                start_char: 10,
                end_char: 18,
            },
            {
                ...sentence(1, 1, 'Next.', 1, 2, 3),
                start_char: 19,
                end_char: 24,
            },
            sentence(2, 2, 'Other tape', 2, 3, 5),
        ];

        expect(
            buildExcerptHighlights(sentences, {
                tape: 1,
                start_char: 12,
                end_char: 24,
                sentence_start_idx: 0,
                sentence_end_idx: 1,
            }),
        ).toEqual([
            {
                idx: 0,
                kind: 'excerpt',
                ranges: [{ start: 2, end: 9 }],
            },
            {
                idx: 1,
                kind: 'excerpt',
                ranges: [{ start: 0, end: 5 }],
            },
        ]);
    });
});
