export interface HostStatRecord {
    size: number;
    mtimeMs: number;
    file: boolean;
    folder: boolean;
    link: boolean;
}

export declare class FileHandleHandle {
    private constructor();
    static open(path: string, flags: string, hasMode: boolean, mode: number): FileHandleHandle;
    static openAsync(path: string, flags: string, hasMode: boolean, mode: number): Promise<FileHandleHandle>;
    isClosed(): boolean;
    read(position: string | null, length: number): Uint8Array;
    readAsync(position: string | null, length: number): Promise<Uint8Array>;
    write(data: Uint8Array, position: string | null): number;
    writeAsync(data: Uint8Array, position: string | null): Promise<number>;
    writeText(data: string, position: string | null): number;
    writeTextAsync(data: string, position: string | null): Promise<number>;
    statAsync(): Promise<HostStatRecord>;
    truncateAsync(length: string): Promise<void>;
    syncAsync(): Promise<void>;
    closeSync(): void;
    closeAsync(): Promise<void>;
    closeQuietly(): void;
}
