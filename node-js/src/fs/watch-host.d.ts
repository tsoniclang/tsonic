export declare class FSWatcherHandle {
    private constructor();
    private readonly identity: never;
}
export declare function startWatchNative(path: string, persistent: boolean, recursive: boolean): FSWatcherHandle;
export declare function watchChanges(handle: FSWatcherHandle, listener: (eventType: string, filename: string | null) => void): () => void;
export declare function watchErrors(handle: FSWatcherHandle, listener: (error: Error) => void): () => void;
export declare function closeWatchNative(handle: FSWatcherHandle): void;
export declare function closedWatchNative(handle: FSWatcherHandle): boolean;

export interface HostWatchRecord {
    eventType: string;
    filename: string | null;
}
export declare class WatchCursor {
    private constructor();
    next(): Promise<HostWatchRecord | null>;
    close(): Promise<void>;
}
export declare function watchIterableNative(path: string, persistent: boolean, recursive: boolean): WatchCursor;
