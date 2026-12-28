import type { Address } from "common:url/endpoint";
// Owns URL, URLSearchParams and URLSearchParamsEntry over the platform globals.
import type { NativeURL, NativeURLSearchParams } from "./url/handles";

declare function nativeCreateURL(input: string): NativeURL;
declare function nativeCreateURLWithBase(input: string, base: string): NativeURL;
declare function nativeURLCanParse(input: string): boolean;
declare function nativeURLCanParseWithBase(input: string, base: string): boolean;
declare function nativeURLSearchParams(url: NativeURL): NativeURLSearchParams;

declare function nativeURLHref(url: NativeURL): string;
declare function nativeURLSetHref(url: NativeURL, value: string): void;
declare function nativeURLOrigin(url: NativeURL): string;
declare function nativeURLProtocol(url: NativeURL): string;
declare function nativeURLSetProtocol(url: NativeURL, value: string): void;
declare function nativeURLUsername(url: NativeURL): string;
declare function nativeURLSetUsername(url: NativeURL, value: string): void;
declare function nativeURLPassword(url: NativeURL): string;
declare function nativeURLSetPassword(url: NativeURL, value: string): void;
declare function nativeURLHost(url: NativeURL): string;
declare function nativeURLSetHost(url: NativeURL, value: string): void;
declare function nativeURLHostname(url: NativeURL): string;
declare function nativeURLSetHostname(url: NativeURL, value: string): void;
declare function nativeURLPort(url: NativeURL): string;
declare function nativeURLSetPort(url: NativeURL, value: string): void;
declare function nativeURLPathname(url: NativeURL): string;
declare function nativeURLSetPathname(url: NativeURL, value: string): void;
declare function nativeURLSearch(url: NativeURL): string;
declare function nativeURLSetSearch(url: NativeURL, value: string): void;
declare function nativeURLHash(url: NativeURL): string;
declare function nativeURLSetHash(url: NativeURL, value: string): void;
declare function nativeURLToString(url: NativeURL): string;
declare function nativeURLToJSON(url: NativeURL): string;

declare function nativeCreateURLSearchParamsEmpty(): NativeURLSearchParams;
declare function nativeCreateURLSearchParamsText(text: string): NativeURLSearchParams;
declare function nativeSearchParamsAppend(
    params: NativeURLSearchParams,
    name: string,
    value: string
): void;
declare function nativeSearchParamsDelete(params: NativeURLSearchParams, name: string): void;
declare function nativeSearchParamsGet(
    params: NativeURLSearchParams,
    name: string
): string | null;
declare function nativeSearchParamsGetAll(
    params: NativeURLSearchParams,
    name: string
): string[];
declare function nativeSearchParamsHas(params: NativeURLSearchParams, name: string): boolean;
declare function nativeSearchParamsSet(
    params: NativeURLSearchParams,
    name: string,
    value: string
): void;
declare function nativeSearchParamsSort(params: NativeURLSearchParams): void;
declare function nativeSearchParamsSize(params: NativeURLSearchParams): uint32;
type Parameter = { name: string, value: string };
declare function nativeSearchParamsEntries(params: NativeURLSearchParams): Parameter[];
declare function nativeSearchParamsKeys(params: NativeURLSearchParams): string[];
declare function nativeSearchParamsValues(params: NativeURLSearchParams): string[];
declare function nativeSearchParamsToString(params: NativeURLSearchParams): string;

export class URL implements Address {
    private readonly handle: NativeURL;
    private parameters: URLSearchParams;

    constructor(input: string) {
        const handle = nativeCreateURL(input);
        const parameters = nativeURLSearchParams(handle);
        this.handle = handle;
        this.parameters = new URLSearchParams(parameters);
    }

    constructor(input: string, base: string) {
        const handle = nativeCreateURLWithBase(input, base);
        const parameters = nativeURLSearchParams(handle);
        this.handle = handle;
        this.parameters = new URLSearchParams(parameters);
    }

    static canParse(input: string): boolean {
        return nativeURLCanParse(input);
    }

    static canParse(input: string, base: string): boolean {
        return nativeURLCanParseWithBase(input, base);
    }

    static parse(input: string): URL | null {
        try {
            return new URL(input);
        } catch {
            return null;
        }
    }

    static parse(input: string, base: string): URL | null {
        try {
            return new URL(input, base);
        } catch {
            return null;
        }
    }

    href(): string {
        return nativeURLHref(this.handle);
    }

    setHref(this: mut<URL>, value: string): void {
        nativeURLSetHref(this.handle, value);
    }

    origin(): string {
        return nativeURLOrigin(this.handle);
    }

    protocol(): string {
        return nativeURLProtocol(this.handle);
    }

    setProtocol(this: mut<URL>, value: string): void {
        nativeURLSetProtocol(this.handle, value);
    }

    username(): string {
        return nativeURLUsername(this.handle);
    }

    setUsername(this: mut<URL>, value: string): void {
        nativeURLSetUsername(this.handle, value);
    }

    password(): string {
        return nativeURLPassword(this.handle);
    }

    setPassword(this: mut<URL>, value: string): void {
        nativeURLSetPassword(this.handle, value);
    }

    host(): string {
        return nativeURLHost(this.handle);
    }

    setHost(this: mut<URL>, value: string): void {
        nativeURLSetHost(this.handle, value);
    }

    hostname(): string {
        return nativeURLHostname(this.handle);
    }

    setHostname(this: mut<URL>, value: string): void {
        nativeURLSetHostname(this.handle, value);
    }

    port(): string {
        return nativeURLPort(this.handle);
    }

    setPort(this: mut<URL>, value: string): void {
        nativeURLSetPort(this.handle, value);
    }

    pathname(): string {
        return nativeURLPathname(this.handle);
    }

    setPathname(this: mut<URL>, value: string): void {
        nativeURLSetPathname(this.handle, value);
    }

    search(): string {
        return nativeURLSearch(this.handle);
    }

    setSearch(this: mut<URL>, value: string): void {
        nativeURLSetSearch(this.handle, value);
    }

    searchParams(this: mut<URL>): mut<URLSearchParams, this> {
        return this.parameters;
    }

    hash(): string {
        return nativeURLHash(this.handle);
    }

    setHash(this: mut<URL>, value: string): void {
        nativeURLSetHash(this.handle, value);
    }

    toString(): string {
        return nativeURLToString(this.handle);
    }

    toJSON(): string {
        return nativeURLToJSON(this.handle);
    }
}

export class URLSearchParamsEntry implements ImplicitlyCopyable {
    readonly name: string;
    readonly value: string;

    constructor(name: string, value: string) {
        this.name = name;
        this.value = value;
    }
}

export class URLSearchParams {
    private readonly handle: NativeURLSearchParams;

    constructor() {
        this.handle = nativeCreateURLSearchParamsEmpty();
    }

    constructor(init: string) {
        this.handle = nativeCreateURLSearchParamsText(init);
    }

    constructor(init: Slice<URLSearchParamsEntry>) {
        const handle = nativeCreateURLSearchParamsEmpty();
        for (const entry of init) {
            nativeSearchParamsAppend(handle, entry.name, entry.value);
        }
        this.handle = handle;
    }

    constructor(handle: NativeURLSearchParams) {
        this.handle = handle;
    }

    append(this: mut<URLSearchParams>, name: string, value: string): void {
        nativeSearchParamsAppend(this.handle, name, value);
    }

    delete(this: mut<URLSearchParams>, name: string): void {
        nativeSearchParamsDelete(this.handle, name);
    }

    get(name: string): string | null {
        return nativeSearchParamsGet(this.handle, name);
    }

    getAll(name: string): string[] {
        return nativeSearchParamsGetAll(this.handle, name);
    }

    has(name: string): boolean {
        return nativeSearchParamsHas(this.handle, name);
    }

    set(this: mut<URLSearchParams>, name: string, value: string): void {
        nativeSearchParamsSet(this.handle, name, value);
    }

    sort(this: mut<URLSearchParams>): void {
        nativeSearchParamsSort(this.handle);
    }

    size(): uint32 {
        return nativeSearchParamsSize(this.handle);
    }

    entries(): URLSearchParamsEntry[] {
        let result: URLSearchParamsEntry[] = [];
        for (const entry of nativeSearchParamsEntries(this.handle)) {
            result.add(new URLSearchParamsEntry(entry.name, entry.value));
        }
        return move(result);
    }

    keys(): string[] {
        return nativeSearchParamsKeys(this.handle);
    }

    values(): string[] {
        return nativeSearchParamsValues(this.handle);
    }

    toString(): string {
        return nativeSearchParamsToString(this.handle);
    }

    forEach(callback: (entry: URLSearchParamsEntry) => void): void {
        const items = this.entries();
        for (const entry of items) {
            callback(entry);
        }
    }
}
