export interface HostStatRecord {
    size: number;
    mtimeMs: number;
    file: boolean;
    folder: boolean;
    link: boolean;
}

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

export interface HostCopySettings {
    recursive: boolean;
    dereference: boolean;
    force: boolean;
    errorOnExist: boolean;
    preserveTimestamps: boolean;
    verbatimSymlinks: boolean;
}

export declare function statNative(path: string, follow: boolean, throwIfNoEntry: boolean): HostStatRecord | null;
export declare function readdirNamesNative(path: string, recursive: boolean): string[];
export declare function readdirEntriesNative(path: string, recursive: boolean): HostEntryRecord[];
export declare function statfsNative(path: string): HostStatFsRecord;
export declare function globOptionsNative(pattern: string, cwd: string | null, exclude: string[] | null): string[];
export declare function readBytesNative(path: string): Uint8Array;
export declare function writeBytesNative(path: string, data: Uint8Array): void;
export declare function appendBytesNative(path: string, data: Uint8Array): void;
export declare function readTextNative(path: string, encoding: string): string;
export declare function chmodNative(path: string, mode: number): void;
export declare function utimesNative(path: string, follow: boolean, atimeSeconds: number, mtimeSeconds: number): void;
export declare function cpNative(from: string, to: string, settings: HostCopySettings): void;
export declare function mkdirNative(path: string, recursive: boolean): string | null;
