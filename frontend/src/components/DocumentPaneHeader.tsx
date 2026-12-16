import { faFileLines } from '@fortawesome/free-regular-svg-icons';
import {
    faChevronLeft,
    faChevronRight,
    faMagnifyingGlass,
} from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Link } from 'react-router';
import { buildBrowsePath, type ReaderRole } from '../readerUrl';
import { BookmarkToggle } from './BookmarkToggle';

interface DocumentPaneHeaderProps {
    title?: string;
    documentId: string;
    role: ReaderRole;
    browseSearch: string;
    anchor: number;
    search: string;
    onSearchChange: (value: string) => void;
    searchOccurrenceCount: number;
    currentSearchOccurrence: number | null;
    onPreviousSearchOccurrence: () => void;
    onNextSearchOccurrence: () => void;
    showTargetPicker: boolean;
}

interface DocumentActionProps {
    browsePath: string;
    browseSearch: string;
    browseLabel: string;
}

const DocumentAction = ({
    browsePath,
    browseSearch,
    browseLabel,
}: DocumentActionProps) => (
    <Link
        to={{ pathname: browsePath, search: browseSearch }}
        aria-label={browseLabel}
        title={browseLabel}
        className="grid h-8 w-8 shrink-0 place-items-center rounded border border-gray-400 bg-white hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500"
    >
        <FontAwesomeIcon
            icon={faFileLines}
            aria-hidden="true"
            className="h-4 w-4 text-gray-500"
        />
    </Link>
);

export const DocumentPaneHeader = ({
    title,
    documentId,
    role,
    browseSearch,
    anchor,
    search,
    onSearchChange,
    searchOccurrenceCount,
    currentSearchOccurrence,
    onPreviousSearchOccurrence,
    onNextSearchOccurrence,
    showTargetPicker,
}: DocumentPaneHeaderProps) => {
    const browsePath = buildBrowsePath(role);
    const browseLabel = `Change ${role} document`;
    const secondaryBrowsePath = showTargetPicker
        ? buildBrowsePath('target')
        : undefined;
    const secondaryBrowseLabel = secondaryBrowsePath
        ? 'Choose target document'
        : undefined;
    const idPrefix = role;

    const identity = (
        <div className="flex min-w-0 basis-52 grow items-center gap-2">
            <DocumentAction
                browsePath={browsePath}
                browseSearch={browseSearch}
                browseLabel={browseLabel}
            />
            <h2 className="min-w-0 font-semibold">
                {title ? `${title} (${documentId})` : documentId}
            </h2>
        </div>
    );
    const searchBar = (
        <div className="flex min-w-0 basis-72 grow items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded border border-gray-400 bg-white px-2">
                <label
                    htmlFor={`${idPrefix}-document-search`}
                    className="shrink-0"
                    title="Search within this testimony"
                >
                    <span className="sr-only">
                        Search within this testimony
                    </span>
                    <FontAwesomeIcon
                        icon={faMagnifyingGlass}
                        aria-hidden="true"
                        className="h-4 w-4 text-gray-500"
                    />
                </label>
                <input
                    id={`${idPrefix}-document-search`}
                    data-search-popover-trigger
                    type="search"
                    value={search}
                    onChange={(event) => onSearchChange(event.target.value)}
                    placeholder="Search document"
                    className="min-h-10 min-w-0 flex-1 bg-white px-3 py-2 font-inherit text-inherit"
                />
                {searchOccurrenceCount > 0 && (
                    <>
                        <span className="shrink-0 text-xs tabular-nums text-gray-600">
                            {(currentSearchOccurrence ?? 0) + 1} /{' '}
                            {searchOccurrenceCount}
                        </span>
                        <button
                            type="button"
                            aria-label="Previous search occurrence"
                            title="Previous search occurrence"
                            onClick={onPreviousSearchOccurrence}
                            className="grid h-8 w-8 shrink-0 place-items-center rounded hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500"
                        >
                            <FontAwesomeIcon
                                icon={faChevronLeft}
                                aria-hidden="true"
                                className="h-4 w-4"
                            />
                        </button>
                        <button
                            type="button"
                            aria-label="Next search occurrence"
                            title="Next search occurrence"
                            onClick={onNextSearchOccurrence}
                            className="grid h-8 w-8 shrink-0 place-items-center rounded hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500"
                        >
                            <FontAwesomeIcon
                                icon={faChevronRight}
                                aria-hidden="true"
                                className="h-4 w-4"
                            />
                        </button>
                    </>
                )}
            </div>
        </div>
    );

    return (
        <header className="flex min-w-0 flex-wrap items-center gap-3">
            {identity}
            {searchBar}
            {secondaryBrowsePath && secondaryBrowseLabel && (
                <div className="flex items-center gap-2">
                    <span className="text-xs max-w-32 text-right">
                        {secondaryBrowseLabel}
                    </span>
                    <DocumentAction
                        browsePath={secondaryBrowsePath}
                        browseSearch={browseSearch}
                        browseLabel={secondaryBrowseLabel}
                    />
                </div>
            )}
            {role === 'target' && (
                <BookmarkToggle
                    documentId={documentId}
                    title={title ?? documentId}
                    anchor={anchor}
                    search={search}
                    showRemoveButton
                />
            )}
        </header>
    );
};
