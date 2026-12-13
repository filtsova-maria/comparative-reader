import type { Range, SimilarSegmentHit, TestimonySentence } from '../api/types';

export interface IndexedWord {
    kind: 'word';
    index: number;
    text: string;
    tape: number;
    seconds: number;
}

export type TranscriptPart = string | IndexedWord;

export interface TranscriptSegment {
    idx: number;
    dividerBefore: boolean;
    keywords: TestimonySentence['keywords'];
    entityIds: string[];
    parts: TranscriptPart[];
}

export interface DocumentLayout {
    segments: TranscriptSegment[];
    words: IndexedWord[];
}

export interface DocumentTextHit {
    idx: number;
    ranges: Range[];
    kind?: 'excerpt';
}

function utf16Offset(text: string, codePointOffset: number): number {
    return Array.from(text).slice(0, codePointOffset).join('').length;
}

export function buildExcerptHighlights(
    sentences: TestimonySentence[],
    hit: Pick<
        SimilarSegmentHit,
        | 'tape'
        | 'start_char'
        | 'end_char'
        | 'sentence_start_idx'
        | 'sentence_end_idx'
    >,
): DocumentTextHit[] {
    return sentences.flatMap((sentence) => {
        if (
            sentence.tape !== hit.tape ||
            sentence.idx < hit.sentence_start_idx ||
            sentence.idx > hit.sentence_end_idx
        ) {
            return [];
        }

        const start = Math.max(hit.start_char, sentence.start_char);
        const end = Math.min(hit.end_char, sentence.end_char);
        if (start >= end) {
            return [];
        }

        return [
            {
                idx: sentence.idx,
                kind: 'excerpt',
                ranges: [
                    {
                        start: utf16Offset(
                            sentence.text,
                            start - sentence.start_char,
                        ),
                        end: utf16Offset(
                            sentence.text,
                            end - sentence.start_char,
                        ),
                    },
                ],
            },
        ];
    });
}

export function buildDocumentLayout(
    sentences: TestimonySentence[],
): DocumentLayout {
    const words: IndexedWord[] = [];
    let previousTape: number | undefined;

    const segments = sentences.map((sentence) => {
        const tokens = sentence.text.split(/(\s+)/);
        const wordCount = tokens.filter(
            (token) => token.length > 0 && !/^\s+$/.test(token),
        ).length;
        let sentenceWordIndex = 0;
        const parts = tokens.flatMap((token): TranscriptPart[] => {
            if (!token) {
                return [];
            }
            if (/^\s+$/.test(token)) {
                return [token];
            }

            const word: IndexedWord = {
                kind: 'word',
                index: sentence.word_start + sentenceWordIndex,
                text: token,
                tape: sentence.tape,
                seconds:
                    sentence.start_tc +
                    ((sentence.end_tc - sentence.start_tc) *
                        sentenceWordIndex++) /
                        wordCount,
            };
            words.push(word);
            return [word];
        });
        const dividerBefore =
            previousTape !== undefined && sentence.tape !== previousTape;
        previousTape = sentence.tape;

        return {
            idx: sentence.idx,
            dividerBefore,
            keywords: sentence.keywords,
            entityIds: sentence.entity_ids ?? [],
            parts,
        };
    });

    return { segments, words };
}

export function formatTimecode(seconds: number): string {
    const wholeSeconds = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(wholeSeconds / 60);
    const remainingSeconds = wholeSeconds % 60;

    return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
}
