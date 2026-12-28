export interface RmOptions { force?: boolean; recursive?: boolean }
export interface NamesOptions { recursive: boolean }
export class Stats {
    private constructor();
    readonly size: number;
    readonly mtimeMs: number;
    isFile(): boolean;
    isDirectory(): boolean;
    isSymbolicLink(): boolean;
}
export declare class Dirent {
    readonly name: string;
    readonly parentPath: string;
    isFile(): boolean;
    isDirectory(): boolean;
    isSymbolicLink(): boolean;
    isFIFO(): boolean;
    isSocket(): boolean;
    isBlockDevice(): boolean;
    isCharacterDevice(): boolean;
}
declare class Dir {
    readSync(): Dirent | null;
    closeSync(): void;
}
export function existsSync(path: string): boolean;
export function globSync(pattern: string): string[];
export function opendirSync(path: string): Dir;
export function realpathSync(path: string): string;
export function accessSync(path: string, mode?: number): void;
export function chownSync(path: string, uid: number, gid: number): void;
export function copyFileSync(src: string, dest: string): void;
export function lchownSync(path: string, uid: number, gid: number): void;
export function linkSync(existingPath: string, newPath: string): void;
export function lstatSync(path: string): Stats;
export function mkdirSync(path: string): void;
export function mkdtempSync(prefix: string): string;
export function readdirSync(path: string, options?: NamesOptions): string[];
export function readlinkSync(path: string): string;
export function renameSync(oldPath: string, newPath: string): void;
export function rmSync(path: string, options?: RmOptions): void;
export function rmdirSync(path: string): void;
export function statSync(path: string): Stats;
export function symlinkSync(target: string, path: string, type?: string): void;
export function truncateSync(path: string, length: number): void;
export function unlinkSync(path: string): void;
export function appendFileSync(path: string, data: Uint8Array): void;
export function writeFileSync(file: string, data: Uint8Array): void;
export function readFileSync(path: string): Uint8Array;
export function chmodSync(path: string, mode: number): void;
export function lutimesSync(path: string, atime: number, mtime: number): void;
export function utimesSync(path: string, atime: number, mtime: number): void;
export function readdirSync(path: string, options: NamesOptions): string[];
