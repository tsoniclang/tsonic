export class URL {
    readonly href: string;
}
export function domainToASCII(domain: string): string;
export function domainToUnicode(domain: string): string;
export function pathToFileURL(path: string): URL;
export function resolve(from: string, to: string): string;
