export declare class FSWatcherHandle {
    readonly closed: boolean;
    private constructor();
    private readonly identity: never;
}
export declare function startWatchNative(path: string, persistent: boolean, recursive: boolean): FSWatcherHandle;
export declare function watchChanges(
    handle: FSWatcherHandle,
    listener: (eventType: string, filename: string | null) => void,
): () => void;
export declare function watchErrors(handle: FSWatcherHandle, listener: (error: Error) => void): () => void;
export declare function closeWatchNative(handle: FSWatcherHandle): void;

export interface HostWatchRecord {
    eventType: string;
    filename: string | null;
}
export declare class WatchCursor {
    private constructor();
    next(): Promise<HostWatchRecord | null>;
    close(): void;
}
export declare function watchIterableNative(path: string, persistent: boolean, recursive: boolean): WatchCursor;
