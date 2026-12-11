import { useCallback, useEffect, useState, type RefObject } from 'react';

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

interface ExpandedSelection extends TextSelection {
    range: Range | null;
}

function sentenceElementAt(
    node: Node,
    container: HTMLElement,
): HTMLElement | null {
    const element = node instanceof Element ? node : node.parentElement;
    const sentence = element?.closest<HTMLElement>('[data-segment-index]');
    return sentence && container.contains(sentence) ? sentence : null;
}

function expandSelectionToSentences(
    selection: Selection,
    container: HTMLElement,
): ExpandedSelection {
    if (selection.rangeCount === 0) {
        return {
            text: selection.toString(),
            keywords: [],
            entityIds: [],
            range: null,
        };
    }

    const range = selection.getRangeAt(0);
    const firstSentence = sentenceElementAt(range.startContainer, container);
    const lastSentence = sentenceElementAt(range.endContainer, container);
    if (!firstSentence || !lastSentence) {
        return {
            text: selection.toString(),
            keywords: [],
            entityIds: [],
            range: null,
        };
    }

    const expandedRange = document.createRange();
    expandedRange.setStart(firstSentence, 0);
    expandedRange.setEnd(lastSentence, lastSentence.childNodes.length);
    const sentences = Array.from(
        container.querySelectorAll<HTMLElement>('[data-segment-index]'),
    );
    const firstIndex = sentences.indexOf(firstSentence);
    const lastIndex = sentences.indexOf(lastSentence);
    const keywords = new Map<number, SelectionKeyword>();
    const entityIds = new Set<string>();
    for (const sentence of sentences.slice(firstIndex, lastIndex + 1)) {
        const sentenceKeywords: unknown = JSON.parse(
            sentence.dataset.keywords ?? '[]',
        );
        if (Array.isArray(sentenceKeywords)) {
            for (const keyword of sentenceKeywords) {
                if (
                    typeof keyword === 'object' &&
                    keyword !== null &&
                    'id' in keyword &&
                    typeof keyword.id === 'number' &&
                    'label' in keyword &&
                    typeof keyword.label === 'string'
                ) {
                    keywords.set(keyword.id, {
                        id: keyword.id,
                        label: keyword.label,
                    });
                }
            }
        }
        const sentenceEntityIds: unknown = JSON.parse(
            sentence.dataset.entityIds ?? '[]',
        );
        if (Array.isArray(sentenceEntityIds)) {
            for (const entityId of sentenceEntityIds) {
                if (typeof entityId === 'string') {
                    entityIds.add(entityId);
                }
            }
        }
    }

    return {
        text: expandedRange.toString(),
        keywords: [...keywords.values()],
        entityIds: [...entityIds],
        range: expandedRange,
    };
}

export function replaceSelectionRange(
    selection: Pick<Selection, 'removeAllRanges' | 'addRange'>,
    range: Range,
): void {
    selection.removeAllRanges();
    selection.addRange(range);
}

/** Track the text selected inside `containerRef`, committed on pointer/key up. */
export function useTextSelection(
    containerRef: RefObject<HTMLElement | null>,
): [TextSelection, () => void] {
    const [selection, setSelection] = useState<TextSelection>({
        text: '',
        keywords: [],
        entityIds: [],
    });

    useEffect(() => {
        const commit = () => {
            const current = window.getSelection();
            const container = containerRef.current;
            if (
                !current ||
                current.isCollapsed ||
                !container ||
                !current.anchorNode ||
                !current.focusNode ||
                !container.contains(current.anchorNode) ||
                !container.contains(current.focusNode)
            ) {
                return;
            }
            const expanded = expandSelectionToSentences(current, container);
            const text = normalizeSelection(expanded.text);
            if (text) {
                if (expanded.range) {
                    replaceSelectionRange(current, expanded.range);
                }
                setSelection({
                    text,
                    keywords: expanded.keywords,
                    entityIds: expanded.entityIds,
                });
            }
        };
        document.addEventListener('pointerup', commit);
        document.addEventListener('keyup', commit);
        return () => {
            document.removeEventListener('pointerup', commit);
            document.removeEventListener('keyup', commit);
        };
    }, [containerRef]);

    const clear = useCallback(
        () => setSelection({ text: '', keywords: [], entityIds: [] }),
        [],
    );
    return [selection, clear];
}
