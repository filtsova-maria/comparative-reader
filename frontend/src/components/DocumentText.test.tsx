import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { TestimonySentence } from '../api/types';
import { buildDocumentLayout } from './documentModel';
import { DocumentText } from './DocumentText';

function sentence(idx: number, text: string): TestimonySentence {
    return {
        idx,
        tape: 1,
        word_start: idx === 4 ? 0 : 3,
        start_char: 0,
        end_char: text.length,
        text,
        start_tc: 0,
        end_tc: 1,
        tc_source: 'interpolated',
        matched_ratio: 1,
        keywords: [],
        entity_ids: ['LOC_BERLIN'],
    };
}

describe('DocumentText', () => {
    it('highlights each search occurrence within its sentence words', () => {
        const layout = buildDocumentLayout([
            sentence(4, '😀 hello help'),
            sentence(5, 'no match here'),
        ]);
        const markup = renderToStaticMarkup(
            <DocumentText
                layout={layout}
                idPrefix="source"
                searchHits={[
                    {
                        idx: 4,
                        ranges: [
                            { start: 3, end: 5 },
                            { start: 9, end: 11 },
                        ],
                    },
                ]}
            />,
        );

        expect(markup.match(/<mark class="bg-blue-300">/g)).toHaveLength(2);
        expect(
            markup.match(/<mark class="bg-blue-300">he<\/mark>/g),
        ).toHaveLength(2);
        expect(markup).toContain('data-word-index="1"');
        expect(markup).toContain('data-word-index="2"');
        expect(markup).toContain('data-entity-ids="[&quot;LOC_BERLIN&quot;]"');
        expect(markup).not.toContain('<mark class="bg-blue-300"> </mark>');
    });

    it('highlights spaces within a continuous excerpt range', () => {
        const layout = buildDocumentLayout([sentence(4, 'one two')]);
        const markup = renderToStaticMarkup(
            <DocumentText
                layout={layout}
                idPrefix="source"
                searchHits={[{ idx: 4, ranges: [{ start: 0, end: 7 }] }]}
            />,
        );

        expect(markup).toContain('<mark class="bg-blue-300"> </mark>');
    });

    it('colors the current search occurrence differently', () => {
        const layout = buildDocumentLayout([sentence(4, 'hello help')]);
        const markup = renderToStaticMarkup(
            <DocumentText
                layout={layout}
                idPrefix="source"
                searchHits={[
                    {
                        idx: 4,
                        ranges: [
                            { start: 0, end: 5 },
                            { start: 6, end: 10 },
                        ],
                    },
                ]}
                currentSearchOccurrence={{
                    idx: 4,
                    range: { start: 6, end: 10 },
                }}
            />,
        );

        expect(markup).toContain('<mark class="bg-blue-300">hello</mark>');
        expect(markup).toContain('<mark class="bg-amber-300">help</mark>');
    });

    it('uses a neutral color for similarity excerpt highlights', () => {
        const layout = buildDocumentLayout([sentence(4, 'hello help')]);
        const markup = renderToStaticMarkup(
            <DocumentText
                layout={layout}
                idPrefix="source"
                searchHits={[
                    {
                        idx: 4,
                        ranges: [{ start: 0, end: 5 }],
                    },
                    {
                        idx: 4,
                        kind: 'excerpt',
                        ranges: [{ start: 6, end: 10 }],
                    },
                ]}
            />,
        );

        expect(markup).toContain('<mark class="bg-blue-300">hello</mark>');
        expect(markup).toContain('<mark class="bg-gray-200">help</mark>');
    });

    it('lets regular search highlights override similarity excerpts', () => {
        const layout = buildDocumentLayout([sentence(4, 'hello help')]);
        const markup = renderToStaticMarkup(
            <DocumentText
                layout={layout}
                idPrefix="source"
                searchHits={[
                    {
                        idx: 4,
                        ranges: [{ start: 6, end: 10 }],
                    },
                    {
                        idx: 4,
                        kind: 'excerpt',
                        ranges: [{ start: 0, end: 10 }],
                    },
                ]}
            />,
        );

        expect(markup).toContain('<mark class="bg-gray-200">hello</mark>');
        expect(markup).toContain('<mark class="bg-blue-300">help</mark>');
    });

    it('adds one back button to the first similarity excerpt range', () => {
        const layout = buildDocumentLayout([
            sentence(4, 'first sentence'),
            sentence(5, 'second sentence'),
        ]);
        const markup = renderToStaticMarkup(
            <DocumentText
                layout={layout}
                idPrefix="source"
                searchHits={[
                    {
                        idx: 4,
                        kind: 'excerpt',
                        ranges: [{ start: 0, end: 14 }],
                    },
                    {
                        idx: 5,
                        kind: 'excerpt',
                        ranges: [{ start: 0, end: 15 }],
                    },
                ]}
                onBackToSimilarity={() => undefined}
            />,
        );

        expect(
            markup.match(/aria-label="Return to source similarity query"/g),
        ).toHaveLength(1);
    });

    it('highlights the separator between continuous excerpt sentences', () => {
        const layout = buildDocumentLayout([
            sentence(4, 'first sentence'),
            sentence(5, 'second sentence'),
        ]);
        const markup = renderToStaticMarkup(
            <DocumentText
                layout={layout}
                idPrefix="source"
                searchHits={[
                    {
                        idx: 4,
                        kind: 'excerpt',
                        ranges: [{ start: 0, end: 14 }],
                    },
                    {
                        idx: 5,
                        kind: 'excerpt',
                        ranges: [{ start: 0, end: 15 }],
                    },
                ]}
            />,
        );

        expect(markup).toContain(
            '<mark class="bg-gray-200"> </mark></span><span data-segment-index="5"',
        );
    });
});
