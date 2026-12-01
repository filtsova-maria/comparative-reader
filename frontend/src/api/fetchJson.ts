import { serverUrl } from './const';

export async function fetchJson<T>(
    path: string,
    errorMessage: string,
    signal?: AbortSignal,
    init?: Omit<RequestInit, 'signal'>,
): Promise<T> {
    const response = await fetch(`${serverUrl}${path}`, { ...init, signal });

    if (!response.ok) {
        throw new Error(
            `${errorMessage}: ${response.status} ${response.statusText}`,
        );
    }

    return response.json();
}
