import { describe, expect, it } from 'vitest';
import { parseBookmarks } from './useBookmarks';

describe('parseBookmarks', () => {
    it('restores saved search and position', () => {
        expect(
            parseBookmarks(
                JSON.stringify([
                    {
                        documentId: '123',
                        title: 'Testimony',
                        anchor: 42,
                        search: 'important phrase',
                    },
                ]),
            ),
        ).toEqual([
            {
                documentId: '123',
                title: 'Testimony',
                anchor: 42,
                search: 'important phrase',
            },
        ]);
    });

    it('migrates bookmarks saved before state was tracked', () => {
        expect(
            parseBookmarks(
                JSON.stringify([{ documentId: '123', title: 'Testimony' }]),
            ),
        ).toEqual([
            { documentId: '123', title: 'Testimony', anchor: 0, search: '' },
        ]);
    });

    it('ignores malformed bookmark records', () => {
        expect(parseBookmarks('[{"documentId":2,"title":false}]')).toEqual([]);
    });
});
