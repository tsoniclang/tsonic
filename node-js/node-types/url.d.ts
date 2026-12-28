export class URLSearchParams {
    toString(): string;
    constructor(init?: string);
    append(name: string, value: string): void;
    delete(name: string, value?: string): void;
    get(name: string): string | null;
    getAll(name: string): string[];
    has(name: string, value?: string): boolean;
    set(name: string, value: string): void;
    sort(): void;
    readonly size: number;
}
export class URL {
    constructor(input: string, base?: string);
    static canParse(input: string, base?: string): boolean;
    static parse(input: string, base?: string): URL | null;
    readonly origin: string;
    readonly searchParams: URLSearchParams;
    href: string;
    protocol: string;
    username: string;
    password: string;
    host: string;
    hostname: string;
    port: string;
    pathname: string;
    search: string;
    hash: string;
}
export function domainToASCII(domain: string): string;
export function domainToUnicode(domain: string): string;
export function pathToFileURL(path: string): URL;
export function resolve(from: string, to: string): string;
