import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    countTestimonies,
    findSimilarSegments,
    listTestimonyMetadata,
} from './testimonies';

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('listTestimonyMetadata', () => {
    it('sends pagination and excluded IDs to the list endpoint', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValue(new Response('[]', { status: 200 }));
        vi.stubGlobal('fetch', fetchMock);

        await listTestimonyMetadata({
            limit: 25,
            offset: 24,
            excluded_ids: ['1', '2'],
        });

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/testimonies?limit=25&offset=24&excluded_ids=1&excluded_ids=2',
            { signal: undefined },
        );
    });
});

describe('countTestimonies', () => {
    it('fetches the filtered total count', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValue(new Response('42', { status: 200 }));
        vi.stubGlobal('fetch', fetchMock);

        await expect(
            countTestimonies({
                language: 'English',
                excluded_ids: ['1'],
            }),
        ).resolves.toBe(42);

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/testimonies/count?language=English&excluded_ids=1',
            { signal: undefined },
        );
    });
});

describe('findSimilarSegments', () => {
    it('sends keyword and entity IDs with the comparison text', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValue(new Response('{}', { status: 200 }));
        vi.stubGlobal('fetch', fetchMock);

        await findSimilarSegments({
            source_document_id: '6052',
            text: 'They lived in Berlin.',
            source_keyword_ids: [7],
            source_entity_ids: ['LOC_BERLIN'],
        });

        expect(fetchMock).toHaveBeenCalledWith('/api/search/similar-segments', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                source_document_id: '6052',
                text: 'They lived in Berlin.',
                source_keyword_ids: [7],
                source_entity_ids: ['LOC_BERLIN'],
            }),
            signal: undefined,
        });
    });

    it('sends an optional target language', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValue(new Response('{}', { status: 200 }));
        vi.stubGlobal('fetch', fetchMock);

        await findSimilarSegments({
            source_document_id: '6052',
            text: 'They lived in Berlin.',
            target_language: 'English',
        });

        expect(fetchMock).toHaveBeenCalledWith('/api/search/similar-segments', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                source_document_id: '6052',
                text: 'They lived in Berlin.',
                target_language: 'English',
            }),
            signal: undefined,
        });
    });
});
