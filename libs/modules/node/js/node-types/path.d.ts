export const delimiter: string;
export const sep: string;
export interface ParsedPath {
    root: string;
    dir: string;
    base: string;
    name: string;
    ext: string;
}
export interface FormatInputPathObject {
    root?: string;
    dir?: string;
    base?: string;
    name?: string;
    ext?: string;
}
export function basename(path: string, suffix?: string): string;
export function dirname(path: string): string;
export function extname(path: string): string;
export function format(pathObject: FormatInputPathObject): string;
export function isAbsolute(path: string): boolean;
export function join(...paths: string[]): string;
export function matchesGlob(path: string, pattern: string): boolean;
export function normalize(path: string): string;
export function parse(path: string): ParsedPath;
export function relative(from: string, to: string): string;
export function resolve(...paths: string[]): string;
export function toNamespacedPath(path: string): string;
