import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type RefObject,
} from 'react';
import type { TestimonySentence } from '../api/types';

export const MIN_SELECTION_CHARS = 3;
export const MAX_SELECTION_CHARS = 2000;

/** Normalize a raw DOM selection into the text sent to the similarity API. */
export function normalizeSelection(raw: string): string {
    const text = raw.replace(/\s+/g, ' ').trim();
    if (text.length < MIN_SELECTION_CHARS) {
        return '';
    }
    return text.slice(0, MAX_SELECTION_CHARS);
}

export interface TextSelection {
    text: string;
    keywords: SelectionKeyword[];
    entityIds: string[];
}

export interface SelectionKeyword {
    id: number;
    label: string;
}

export type TextSelectionChangeHandler = (
    selection: string,
    keywords: SelectionKeyword[],
    entityIds: string[],
) => void;

interface UseTextSelectionOptions {
    documentId: string;
    onSelectionChange?: TextSelectionChangeHandler;
    segments: TestimonySentence[];
}

type SelectionSegmentMetadata = Pick<
    TestimonySentence,
    'idx' | 'keywords' | 'entity_ids'
>;

function sentenceElementAt(
    node: Node,
    container: HTMLElement,
): HTMLElement | null {
    const element = node instanceof Element ? node : node.parentElement;
    const sentence = element?.closest<HTMLElement>('[data-segment-index]');
    return sentence && container.contains(sentence) ? sentence : null;
}

export function selectionMetadataForSegments(
    segmentIndexes: number[],
    segmentByIndex: ReadonlyMap<number, SelectionSegmentMetadata>,
): Pick<TextSelection, 'keywords' | 'entityIds'> {
    const keywords = new Map<number, SelectionKeyword>();
    const entityIds = new Set<string>();
    for (const segmentIndex of segmentIndexes) {
        const segment = segmentByIndex.get(segmentIndex);
        if (!segment) {
            continue;
        }
        for (const keyword of segment.keywords) {
            keywords.set(keyword.id, {
                id: keyword.id,
                label: keyword.label,
            });
        }
        for (const entityId of segment.entity_ids ?? []) {
            entityIds.add(entityId);
        }
    }

    return {
        keywords: [...keywords.values()],
        entityIds: [...entityIds],
    };
}

function selectionMetadata(
    selection: Selection,
    container: HTMLElement,
    segmentByIndex: ReadonlyMap<number, SelectionSegmentMetadata>,
): Pick<TextSelection, 'keywords' | 'entityIds'> {
    if (selection.rangeCount === 0) {
        return { keywords: [], entityIds: [] };
    }
    const range = selection.getRangeAt(0);
    const firstSentence = sentenceElementAt(range.startContainer, container);
    const lastSentence = sentenceElementAt(range.endContainer, container);
    if (!firstSentence || !lastSentence) {
        return { keywords: [], entityIds: [] };
    }
    const segmentIndexes: number[] = [];
    let sentenceElement: HTMLElement | null = firstSentence;
    while (sentenceElement) {
        segmentIndexes.push(Number(sentenceElement.dataset.segmentIndex));
        if (sentenceElement === lastSentence) {
            break;
        }
        sentenceElement =
            sentenceElement.nextElementSibling as HTMLElement | null;
    }

    return selectionMetadataForSegments(segmentIndexes, segmentByIndex);
}

/** Track the text selected inside `containerRef`, committed on pointer/key up. */
export function useTextSelection(
    containerRef: RefObject<HTMLElement | null>,
    { documentId, onSelectionChange, segments }: UseTextSelectionOptions,
): [TextSelection, () => void, (text: string) => void] {
    const [selection, setSelection] = useState<TextSelection>({
        text: '',
        keywords: [],
        entityIds: [],
    });
    const previousDocumentId = useRef(documentId);
    const segmentByIndex = useMemo(
        () =>
            new Map<number, SelectionSegmentMetadata>(
                segments.map((segment) => [segment.idx, segment]),
            ),
        [segments],
    );

    useEffect(() => {
        const commit = (event: PointerEvent | KeyboardEvent) => {
            const current = window.getSelection();
            const container = containerRef.current;
            if (
                !container ||
                (event.type === 'pointerup' &&
                    (!(event.target instanceof Node) ||
                        !container.contains(event.target))) ||
                (event.type === 'keyup' &&
                    event.target instanceof Element &&
                    event.target.closest(
                        'button, a, input, select, textarea, [contenteditable="true"], [role="button"]',
                    ))
            ) {
                return;
            }
            if (
                !current ||
                current.isCollapsed ||
                !current.anchorNode ||
                !current.focusNode ||
                !container.contains(current.anchorNode) ||
                !container.contains(current.focusNode)
            ) {
                return;
            }
            const text = normalizeSelection(current.toString());
            if (text) {
                const metadata = selectionMetadata(
                    current,
                    container,
                    segmentByIndex,
                );
                setSelection({
                    text,
                    ...metadata,
                });
            }
        };
        document.addEventListener('pointerup', commit);
        document.addEventListener('keyup', commit);
        return () => {
            document.removeEventListener('pointerup', commit);
            document.removeEventListener('keyup', commit);
        };
    }, [containerRef, segmentByIndex]);

    const clear = useCallback(
        () => setSelection({ text: '', keywords: [], entityIds: [] }),
        [],
    );
    useEffect(() => {
        if (previousDocumentId.current !== documentId) {
            previousDocumentId.current = documentId;
            clear();
            onSelectionChange?.('', [], []);
            return;
        }
        onSelectionChange?.(
            selection.text,
            selection.keywords,
            selection.entityIds,
        );
    }, [clear, documentId, onSelectionChange, selection]);

    const restore = useCallback(
        (text: string) => {
            const container = containerRef.current;
            const current = window.getSelection();
            if (!container || !current) {
                return;
            }

            const query = normalizeSelection(text);
            if (!query) {
                return;
            }

            const walker = document.createTreeWalker(
                container,
                NodeFilter.SHOW_TEXT,
            );
            const normalizedCharacters: Array<{
                node: Text;
                offset: number;
            }> = [];
            let normalizedText = '';
            let pendingWhitespace = false;
            let node: Text | null;
            while ((node = walker.nextNode() as Text | null)) {
                for (let offset = 0; offset < node.data.length; offset += 1) {
                    if (/\s/.test(node.data[offset])) {
                        pendingWhitespace = normalizedText.length > 0;
                    } else {
                        if (pendingWhitespace) {
                            normalizedText += ' ';
                            normalizedCharacters.push({
                                node,
                                offset: offset - 1,
                            });
                            pendingWhitespace = false;
                        }
                        normalizedText += node.data[offset];
                        normalizedCharacters.push({ node, offset });
                    }
                }
            }

            const matchStart = normalizedText.indexOf(query);
            if (matchStart < 0) {
                return;
            }
            const matchEnd = matchStart + query.length;
            const start = normalizedCharacters[matchStart];
            const end = normalizedCharacters[matchEnd - 1];
            if (!start || !end) {
                return;
            }

            const range = document.createRange();
            range.setStart(start.node, start.offset);
            range.setEnd(end.node, end.offset + 1);
            current.removeAllRanges();
            current.addRange(range);
            setSelection({
                text: query,
                ...selectionMetadata(current, container, segmentByIndex),
            });
        },
        [containerRef, segmentByIndex],
    );
    return [selection, clear, restore];
}
