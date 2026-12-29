import type { Stats, Dirent } from "../../node-types/fs.js";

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

export declare function mkdirNative(path: string, recursive: boolean): Promise<string | null>;
export declare function statfsNative(path: string): Promise<HostStatFsRecord>;
export declare function lstatNative(path: string, throwIfNoEntry: boolean): Promise<Stats | null>;
export declare function readTextNative(path: string, encoding: string): Promise<string>;
export declare function cpNative(from: string, to: string, settings: HostCopySettings): Promise<void>;

export declare class DirectoryCursor {
    private constructor();
    next(): Promise<Dirent | null>;
    close(): void;
}
export declare class GlobCursor {
    private constructor();
    next(): Promise<string | null>;
    close(): void;
}
export declare function directoryEntries(path: string): DirectoryCursor;
export declare function globEntries(pattern: string, cwd: string | null, exclude?: string[]): GlobCursor;
export declare function directoryRecords(path: string, recursive: boolean): Promise<Dirent[]>;
