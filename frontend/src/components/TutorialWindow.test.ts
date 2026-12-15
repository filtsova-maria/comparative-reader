import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    hasTutorialBeenShown,
    markTutorialShown,
    TUTORIAL_STORAGE_KEY,
} from './TutorialWindow';

describe('tutorial preference', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('reads whether the tutorial has been shown', () => {
        const getItem = vi.fn().mockReturnValue('true');
        vi.stubGlobal('localStorage', { getItem });

        expect(hasTutorialBeenShown()).toBe(true);
        expect(getItem).toHaveBeenCalledWith(TUTORIAL_STORAGE_KEY);
    });

    it('stores that the tutorial has been shown', () => {
        const setItem = vi.fn();
        vi.stubGlobal('localStorage', { setItem });

        markTutorialShown();

        expect(setItem).toHaveBeenCalledWith(TUTORIAL_STORAGE_KEY, 'true');
    });
});
