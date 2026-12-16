import { useEffect, useState } from 'react';
import {
    useSimilarSegments,
    useTestimonyLanguages,
    useTestimonyMetadata,
} from '../api/queries';
import type { SimilarSegmentHit } from '../api/types';
import type { SelectionKeyword } from '../hooks/useTextSelection';
import { BookmarkToggle } from './BookmarkToggle';
import { useToast } from './Toast';
import { faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';

interface SimilarExcerptsPanelProps {
    documentId: string;
    selection: string;
    keywords: SelectionKeyword[];
    entityIds: string[];
    onOpen: (hit: SimilarSegmentHit) => void;
    onClose: () => void;
}

function formatTimecode(seconds: number | null | undefined): string | null {
    if (seconds == null) {
        return null;
    }
    const total = Math.floor(seconds);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (value: number) => String(value).padStart(2, '0');
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export const SimilarExcerptsPanel = ({
    documentId,
    selection,
    keywords,
    entityIds,
    onOpen,
    onClose,
}: SimilarExcerptsPanelProps) => {
    const [language, setLanguage] = useState('');
    const languagesQuery = useTestimonyLanguages();
    const query = useSimilarSegments(
        documentId,
        selection,
        keywords.map((keyword) => keyword.id),
        entityIds,
        language,
    );
    const showToast = useToast();

    useEffect(() => {
        if (query.isError) {
            showToast(query.error.message, 'error');
            onClose();
        }
    }, [query.isError, query.error, showToast, onClose]);

    if (query.isError) {
        return null;
    }

    return (
        <aside
            aria-label="Similar excerpts"
            className="flex h-[calc(100vh-12rem)] min-h-0 min-w-0 flex-col rounded-md border border-gray-300 bg-white lg:h-full"
        >
            <header className="flex items-start gap-2 border-b border-gray-200 px-4 py-3">
                <div className="min-w-0 flex-1">
                    <h2 className="m-0 text-sm font-semibold">
                        Similar excerpts
                    </h2>
                    <p
                        title={selection}
                        className="m-0 truncate text-xs text-gray-600"
                    >
                        “{selection}”
                    </p>
                    {entityIds.length > 0 && (
                        <div
                            role="group"
                            aria-label="Query segment named entities"
                            className="mt-1 flex flex-wrap gap-1"
                        >
                            {entityIds.map((entity) => (
                                <span
                                    key={entity}
                                    className="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-700"
                                >
                                    {entity}
                                </span>
                            ))}
                        </div>
                    )}
                    {keywords.length > 0 && (
                        <div
                            role="group"
                            aria-label="Query segment metadata keywords"
                            className="mt-1 flex flex-wrap gap-1"
                        >
                            {keywords.map(({ id, label }) => (
                                <span
                                    key={id}
                                    className="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-700"
                                >
                                    {label}
                                </span>
                            ))}
                        </div>
                    )}
                    <label className="mt-2 flex items-center gap-2 text-xs text-gray-600">
                        <span>Language</span>
                        <select
                            value={language}
                            onChange={(event) =>
                                setLanguage(event.target.value)
                            }
                            disabled={languagesQuery.isPending}
                            className="min-h-8 rounded border border-gray-400 bg-white px-2 py-1 text-xs text-gray-700"
                        >
                            <option value="">All languages</option>
                            {languagesQuery.data?.map((option) => (
                                <option key={option} value={option}>
                                    {option}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>
                <button
                    type="button"
                    aria-label="Close similar excerpts"
                    className="text-gray-500 hover:text-gray-900"
                    onClick={onClose}
                >
                    ×
                </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
                {query.isPending && (
                    <p role="status" className="m-0 text-sm">
                        <FontAwesomeIcon
                            icon={faSpinner}
                            spin
                            aria-hidden="true"
                        />
                        Finding similar excerpts...
                    </p>
                )}
                {query.isSuccess && query.data.groups.length === 0 && (
                    <p className="m-0 text-sm">
                        No similar excerpts in other testimonies.
                    </p>
                )}
                {query.isSuccess && query.data.groups.length > 0 && (
                    <ol className="m-0 list-none space-y-4 p-0">
                        {query.data.groups.map((group) => (
                            <SimilarDocumentResults
                                key={group.document_id}
                                documentId={group.document_id}
                                segments={group.segments}
                                onOpen={onOpen}
                            />
                        ))}
                    </ol>
                )}
            </div>
        </aside>
    );
};

interface SimilarDocumentResultsProps {
    documentId: string;
    segments: SimilarSegmentHit[];
    onOpen: (hit: SimilarSegmentHit) => void;
}

const SimilarDocumentResults = ({
    documentId,
    segments,
    onOpen,
}: SimilarDocumentResultsProps) => {
    const metadataQuery = useTestimonyMetadata(documentId);
    const showToast = useToast();
    const title = metadataQuery.data?.Bio.FullName ?? documentId;

    useEffect(() => {
        if (metadataQuery.isError) {
            showToast(metadataQuery.error.message, 'error');
        }
    }, [metadataQuery.isError, metadataQuery.error, showToast]);

    return (
        <li>
            <div className="mb-1 flex items-center justify-between gap-2">
                <h3 className="m-0 min-w-0 truncate text-sm font-semibold text-gray-700">
                    {title} ({documentId})
                </h3>
                <BookmarkToggle
                    documentId={documentId}
                    title={title}
                    anchor={segments[0]?.anchor ?? 0}
                    compact
                    showRemoveButton
                />
            </div>
            <ol className="m-0 list-none space-y-1 p-0">
                {segments.map((hit) => {
                    const matchedTags = [
                        ...(hit.matched_entities ?? []),
                        ...(hit.matched_keyword_labels ?? []),
                    ];
                    return (
                        <li key={hit.segment_id}>
                            <button
                                type="button"
                                title={hit.text}
                                className="w-full rounded border border-gray-200 px-3 py-2 text-left text-sm hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500"
                                onClick={() => onOpen(hit)}
                            >
                                <span className="mb-1 block text-xs text-gray-600">
                                    Tape {hit.tape}
                                    {formatTimecode(hit.start_tc) &&
                                        ` · ${formatTimecode(hit.start_tc)}`}
                                    {' · '}
                                    Score {hit.score.toFixed(2)}
                                </span>
                                <span className="line-clamp-4">{hit.text}</span>
                                {matchedTags.length > 0 && (
                                    <span className="mt-1 flex flex-wrap gap-1">
                                        {matchedTags.map((tag) => (
                                            <span
                                                key={tag}
                                                className="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-700"
                                            >
                                                {tag}
                                            </span>
                                        ))}
                                    </span>
                                )}
                            </button>
                        </li>
                    );
                })}
            </ol>
        </li>
    );
};
