import { useEffect, useRef } from 'react';
import {
    faArrowLeft,
    faBookmark,
    faFileLines,
    faICursor,
    faMagnifyingGlass,
    faRightLeft,
} from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';

export const TUTORIAL_STORAGE_KEY = 'comparative-reader:tutorial-shown';

export function hasTutorialBeenShown(): boolean {
    try {
        return localStorage.getItem(TUTORIAL_STORAGE_KEY) === 'true';
    } catch (error) {
        console.error('Could not access tutorial preference.', error);
        return false;
    }
}

export function markTutorialShown(): void {
    try {
        localStorage.setItem(TUTORIAL_STORAGE_KEY, 'true');
    } catch (error) {
        console.error('Could not save tutorial preference.', error);
    }
}

interface TutorialWindowProps {
    isOpen: boolean;
    onClose: () => void;
}

const features = [
    {
        icon: faFileLines,
        title: 'Change documents',
        description: 'Choose another source or target testimony.',
    },
    {
        icon: faMagnifyingGlass,
        title: 'Search a document',
        description: 'Find and step through occurrences in the text.',
    },
    {
        icon: faICursor,
        title: 'Find similar excerpts',
        description: 'Select text to search other testimonies for matches.',
    },
    {
        icon: faRightLeft,
        title: 'Swap documents',
        description: 'Exchange the source and target testimonies.',
    },
    {
        icon: faArrowLeft,
        title: 'Return to the query',
        description: 'Reopen the source selection after opening a result.',
    },
    {
        icon: faBookmark,
        title: 'Bookmark a target',
        description: 'Save a target document and its current position.',
    },
];

export const TutorialWindow = ({ isOpen, onClose }: TutorialWindowProps) => {
    const closeRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!isOpen) {
            return;
        }
        closeRef.current?.focus();
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
            }
        };
        document.addEventListener('keydown', closeOnEscape);
        return () => document.removeEventListener('keydown', closeOnEscape);
    }, [isOpen, onClose]);

    if (!isOpen) {
        return null;
    }

    return (
        <div
            className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
            onPointerDown={(event) => {
                if (event.target === event.currentTarget) {
                    onClose();
                }
            }}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="tutorial-title"
                className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-gray-300 bg-white shadow-xl"
            >
                <header className="flex items-start gap-4 border-b border-gray-200 px-5 py-4">
                    <div className="min-w-0 flex-1">
                        <h2
                            id="tutorial-title"
                            className="m-0 text-lg font-semibold"
                        >
                            Comparative Reader tutorial
                        </h2>
                        <p className="m-0 mt-1 text-sm text-gray-600">
                            Compare testimony documents and follow related
                            passages across the archive.
                        </p>
                    </div>
                    <button
                        ref={closeRef}
                        type="button"
                        aria-label="Close tutorial"
                        onClick={onClose}
                        className="grid h-8 w-8 shrink-0 place-items-center rounded border border-gray-400 text-gray-600 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500"
                    >
                        ×
                    </button>
                </header>
                <div className="px-5 py-4">
                    <p className="m-0 text-sm leading-6 text-gray-700">
                        Comparative Reader places source and target testimonies
                        side by side. Search within a document, highlight a
                        passage to find similar excerpts, and move between
                        related moments without losing your place.
                    </p>
                    <h3 className="mb-3 mt-5 text-sm font-semibold">
                        Main controls
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                        {features.map(({ icon, title, description }) => (
                            <div
                                key={title}
                                className="flex items-center gap-3 rounded-md border border-gray-200 p-3"
                            >
                                <span
                                    aria-hidden="true"
                                    className="grid h-9 w-9 shrink-0 place-items-center rounded border border-gray-400 bg-white text-gray-600"
                                >
                                    <FontAwesomeIcon
                                        icon={icon}
                                        className="h-4 w-4"
                                    />
                                </span>
                                <span className="min-w-0">
                                    <span className="block text-sm font-semibold">
                                        {title}
                                    </span>
                                    <span className="block text-xs leading-5 text-gray-600">
                                        {description}
                                    </span>
                                </span>
                            </div>
                        ))}
                    </div>
                    <div className="mt-5 flex justify-end gap-2">
                        <p className="m-0 text-sm leading-6 text-gray-700">
                            You can access this help window again by clicking
                            the question mark icon in the left upper corner.
                        </p>
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded border border-gray-400 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500 min-w-max"
                        >
                            Got it
                        </button>
                    </div>
                </div>
            </section>
        </div>
    );
};
