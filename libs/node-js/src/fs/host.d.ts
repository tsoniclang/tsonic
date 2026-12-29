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

export declare function statNative(path: string, follow: boolean, throwIfNoEntry: boolean): Stats | null;
export declare function statfsNative(path: string): HostStatFsRecord;
export declare function globOptionsNative(pattern: string, cwd: string | null, exclude?: string[]): string[];
export declare function readTextNative(path: string, encoding: string): string;
export declare function cpNative(from: string, to: string, settings: HostCopySettings): void;
export declare function mkdirNative(path: string, recursive: boolean): string | null;
export declare function directoryRecords(path: string, recursive: boolean): Dirent[];
