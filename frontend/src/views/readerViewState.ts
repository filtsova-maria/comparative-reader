import type { SimilarSegmentHit } from '../api/types';
import type { ReaderRole } from '../readerUrl';
import type { SelectionKeyword } from '../hooks/useTextSelection';

export interface SimilaritySelection {
    role: ReaderRole;
    documentId: string;
    text: string;
    keywords: SelectionKeyword[];
    entityIds: string[];
}

export type ReaderViewMode =
    | { type: 'idle' }
    | {
          type: 'similarity';
          selection: SimilaritySelection;
          selectionToRestore?: string;
      }
    | {
          type: 'viewingExcerpt';
          hit: SimilarSegmentHit;
          returnTo: SimilaritySelection | null;
      };

export type ReaderViewAction =
    | { type: 'selectionChanged'; selection: SimilaritySelection }
    | { type: 'selectionCleared'; role: ReaderRole }
    | { type: 'openExcerpt'; hit: SimilarSegmentHit }
    | { type: 'returnToSimilarity' }
    | { type: 'reset' };

export const initialReaderViewMode: ReaderViewMode = { type: 'idle' };

export function readerViewReducer(
    mode: ReaderViewMode,
    action: ReaderViewAction,
): ReaderViewMode {
    switch (action.type) {
        case 'selectionChanged':
            return { type: 'similarity', selection: action.selection };
        case 'selectionCleared':
            return mode.type === 'similarity' &&
                mode.selection.role === action.role
                ? initialReaderViewMode
                : mode;
        case 'openExcerpt':
            return {
                type: 'viewingExcerpt',
                hit: action.hit,
                returnTo: mode.type === 'similarity' ? mode.selection : null,
            };
        case 'returnToSimilarity':
            return mode.type === 'viewingExcerpt' && mode.returnTo
                ? {
                      type: 'similarity',
                      selection: mode.returnTo,
                      selectionToRestore: mode.returnTo.text,
                  }
                : mode;
        case 'reset':
            return initialReaderViewMode;
    }
}
