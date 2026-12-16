import { describe, expect, it } from 'vitest';
import type { SimilarSegmentHit } from '../api/types';
import {
    initialReaderViewMode,
    readerViewReducer,
    type SimilaritySelection,
} from './readerViewState';

const selection: SimilaritySelection = {
    role: 'source',
    documentId: 'source-1',
    text: 'selected text',
    keywords: [{ id: 1, label: 'keyword' }],
    entityIds: ['ENTITY_1'],
};

const hit: SimilarSegmentHit = {
    segment_id: 'segment-1',
    document_id: 'target-1',
    tape: 1,
    text: 'similar excerpt',
    score: 0.9,
    start_char: 0,
    end_char: 15,
    anchor: 12,
    sentence_start_idx: 0,
    sentence_end_idx: 1,
};

describe('readerViewReducer', () => {
    it('returns to the originating similarity selection and requests text restoration', () => {
        const similarityMode = readerViewReducer(initialReaderViewMode, {
            type: 'selectionChanged',
            selection,
        });
        const excerptMode = readerViewReducer(similarityMode, {
            type: 'openExcerpt',
            hit,
        });

        expect(excerptMode).toEqual({
            type: 'viewingExcerpt',
            hit,
            returnTo: selection,
        });
        expect(
            readerViewReducer(excerptMode, { type: 'returnToSimilarity' }),
        ).toEqual({
            type: 'similarity',
            selection,
            selectionToRestore: selection.text,
        });
    });

    it('does not return from an excerpt without a prior similarity selection', () => {
        const excerptMode = readerViewReducer(initialReaderViewMode, {
            type: 'openExcerpt',
            hit,
        });

        expect(excerptMode).toEqual({
            type: 'viewingExcerpt',
            hit,
            returnTo: null,
        });
        expect(
            readerViewReducer(excerptMode, { type: 'returnToSimilarity' }),
        ).toBe(excerptMode);
    });

    it('resets the mode to idle', () => {
        const excerptMode = readerViewReducer(
            readerViewReducer(initialReaderViewMode, {
                type: 'selectionChanged',
                selection,
            }),
            { type: 'openExcerpt', hit },
        );

        expect(readerViewReducer(excerptMode, { type: 'reset' })).toEqual({
            type: 'idle',
        });
    });
});
