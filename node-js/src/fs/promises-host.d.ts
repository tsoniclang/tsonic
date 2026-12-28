export interface HostEntryRecord {
    name: string;
    parentPath: string;
    file: boolean;
    folder: boolean;
    link: boolean;
    fifo: boolean;
    socket: boolean;
    blockDevice: boolean;
    characterDevice: boolean;
}

export interface HostStatFsRecord {
    type: string;
    bsize: string;
    blocks: string;
    bfree: string;
    bavail: string;
    files: string;
    ffree: string;
}

export interface HostStatRecord {
    size: number;
    mtimeMs: number;
    file: boolean;
    folder: boolean;
    link: boolean;
}

export interface HostCopySettings {
    recursive: boolean;
    dereference: boolean;
    force: boolean;
    errorOnExist: boolean;
    preserveTimestamps: boolean;
    verbatimSymlinks: boolean;
}

export declare function mkdirNative(path: string, recursive: boolean): Promise<string | null>;
export declare function readdirNamesNative(path: string, recursive: boolean): Promise<string[]>;
export declare function readdirEntriesNative(path: string, recursive: boolean): Promise<HostEntryRecord[]>;
export declare function statfsNative(path: string): Promise<HostStatFsRecord>;
export declare function lstatNative(path: string, throwIfNoEntry: boolean): Promise<HostStatRecord | null>;
export declare function readBytesNative(path: string): Promise<Uint8Array>;
export declare function writeBytesNative(path: string, data: Uint8Array): Promise<void>;
export declare function appendBytesNative(path: string, data: Uint8Array): Promise<void>;
export declare function readTextNative(path: string, encoding: string): Promise<string>;
export declare function chmodNative(path: string, mode: number): Promise<void>;
export declare function utimesNative(path: string, follow: boolean, atimeSeconds: number, mtimeSeconds: number): Promise<void>;
export declare function cpNative(from: string, to: string, settings: HostCopySettings): Promise<void>;

export declare class DirectoryCursor {
    private constructor();
    next(): Promise<HostEntryRecord | null>;
    close(): Promise<void>;
}
export declare class GlobCursor {
    private constructor();
    next(): Promise<string | null>;
    close(): Promise<void>;
}
export declare function directoryEntries(path: string): DirectoryCursor;
export declare function globEntries(pattern: string, cwd: string | null, exclude?: string[]): GlobCursor;
