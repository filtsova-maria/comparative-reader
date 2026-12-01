import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
    type PropsWithChildren,
} from 'react';

type ToastTone = 'info' | 'error';

interface Toast {
    id: number;
    message: string;
    tone: ToastTone;
}

type ShowToast = (message: string, tone?: ToastTone) => void;

const ToastContext = createContext<ShowToast | null>(null);
const TOAST_DURATION_MS = 5000;

export function ToastProvider({ children }: PropsWithChildren) {
    const [toasts, setToasts] = useState<Toast[]>([]);
    const nextId = useRef(0);
    const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

    const dismiss = useCallback((id: number) => {
        clearTimeout(timers.current.get(id));
        timers.current.delete(id);
        setToasts((current) => current.filter((toast) => toast.id !== id));
    }, []);

    const show = useCallback<ShowToast>(
        (message, tone = 'info') => {
            const id = nextId.current++;
            setToasts((current) => [...current, { id, message, tone }]);
            timers.current.set(
                id,
                setTimeout(() => dismiss(id), TOAST_DURATION_MS),
            );
        },
        [dismiss],
    );

    useEffect(() => {
        const pending = timers.current;
        return () => pending.forEach(clearTimeout);
    }, []);

    return (
        <ToastContext.Provider value={show}>
            {children}
            <div
                aria-live="polite"
                className="pointer-events-none fixed bottom-4 left-1/2 z-50 flex w-full max-w-md -translate-x-1/2 flex-col gap-2 px-4"
            >
                {toasts.map((toast) => (
                    <div
                        key={toast.id}
                        role={toast.tone === 'error' ? 'alert' : 'status'}
                        className={`pointer-events-auto flex items-start gap-3 rounded-md px-4 py-3 text-sm shadow-lg ${
                            toast.tone === 'error'
                                ? 'bg-red-700 text-white'
                                : 'bg-gray-900 text-white'
                        }`}
                    >
                        <span className="flex-1">{toast.message}</span>
                        <button
                            type="button"
                            aria-label="Dismiss notification"
                            className="opacity-80 hover:opacity-100"
                            onClick={() => dismiss(toast.id)}
                        >
                            ×
                        </button>
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}

export function useToast(): ShowToast {
    const show = useContext(ToastContext);
    if (!show) {
        throw new Error('useToast must be used within ToastProvider.');
    }
    return show;
}
