export class Stats {
    readonly size: number;
    readonly mtimeMs: number;
    isFile(): boolean;
    isDirectory(): boolean;
    isSymbolicLink(): boolean;
}
export interface RmOptions { recursive?: boolean; force?: boolean }
export interface MakeDirectoryOptions { recursive?: boolean; mode?: number }
export function appendFileSync(path: string, data: string | Uint8Array): void;
export function copyFileSync(src: string, dest: string, mode?: number): void;
export function existsSync(path: string): boolean;
export function lstatSync(path: string): Stats;
export function mkdirSync(path: string): void;
export function mkdirSync(path: string, options: { recursive: true; mode?: number }): string | undefined;
export function mkdirSync(path: string, options: MakeDirectoryOptions): string | undefined;
export function mkdtempSync(prefix: string): string;
export function readFileSync(path: string): Uint8Array;
export function readFileSync(path: string, options: string): string;
export function readdirSync(path: string): string[];
export function realpathSync(path: string): string;
export function renameSync(oldPath: string, newPath: string): void;
export function rmSync(path: string, options?: RmOptions): void;
export function statSync(path: string): Stats;
export function symlinkSync(target: string, path: string, type?: "file" | "dir" | "junction"): void;
export function unlinkSync(path: string): void;
export function writeFileSync(file: string, data: string | Uint8Array): void;
export function openSync(path: string, flags: string | number, mode?: number): number;
export function closeSync(fd: number): void;
export function accessSync(path: string, mode?: number): void;
export function chmodSync(path: string, mode: number | string): void;
export function readlinkSync(path: string): string;
export function truncateSync(path: string, len?: number): void;
declare class Watcher { close(): void }
export function watch(filename: string, options?: string): Watcher;
export function readFile(path: string, callback: (error: Error | null, data: Uint8Array) => void): void;
export function stat(path: string, callback: (error: Error | null, stats: Stats) => void): void;
