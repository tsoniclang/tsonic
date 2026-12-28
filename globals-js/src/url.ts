import { ImplicitlyCopyable } from "lang:capabilities";
import { uint32From } from "common:numbers/exact";
import {
    HostParameter_Object,
    nativeSearchParamsEntries as jsNativeSearchParamsEntries,
    nativeSearchParamsKeys,
    nativeSearchParamsValues
} from "./url/host.js";
import type { Address } from "common:url/endpoint";
// Owns URL, URLSearchParams and URLSearchParamsEntry over the platform globals.
import { NativeURL, NativeURLSearchParams } from "./url/handles";

function nativeSearchParamsSize(params: NativeURLSearchParams): uint32 {
    return uint32From(params.size());
}
type Parameter = { name: string, value: string };
function nativeSearchParamsEntries(params: NativeURLSearchParams): Parameter[] {
    return readParameterList(jsNativeSearchParamsEntries(params));
}

function parseUrl(input: string, base: string | null): NativeURL {
    try {
        if (base === null) return new NativeURL(input);
        return new NativeURL(input, base);
    } catch {
        throw new Error("ERR_INVALID_URL: Invalid URL");
    }
}

export class URL implements Address {
    private readonly handle: NativeURL;
    private parameters: URLSearchParams;

    constructor(input: string) {
        const handle = parseUrl(input, null);
        const parameters = handle.searchParams();
        this.handle = handle;
        this.parameters = new URLSearchParams(parameters);
    }

    constructor(input: string, base: string) {
        const handle = parseUrl(input, base);
        const parameters = handle.searchParams();
        this.handle = handle;
        this.parameters = new URLSearchParams(parameters);
    }

    static canParse(input: string): boolean {
        return NativeURL.canParse(input);
    }

    static canParse(input: string, base: string): boolean {
        return NativeURL.canParse(input, base);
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
        return this.handle.href();
    }

    setHref(this: mut<URL>, value: string): void {
        try { this.handle.href(value); }
        catch { throw new Error("ERR_INVALID_URL: Invalid URL"); }
    }

    origin(): string {
        return this.handle.origin();
    }

    protocol(): string {
        return this.handle.protocol();
    }

    setProtocol(this: mut<URL>, value: string): void {
        this.handle.protocol(value);
    }

    username(): string {
        return this.handle.username();
    }

    setUsername(this: mut<URL>, value: string): void {
        this.handle.username(value);
    }

    password(): string {
        return this.handle.password();
    }

    setPassword(this: mut<URL>, value: string): void {
        this.handle.password(value);
    }

    host(): string {
        return this.handle.host();
    }

    setHost(this: mut<URL>, value: string): void {
        this.handle.host(value);
    }

    hostname(): string {
        return this.handle.hostname();
    }

    setHostname(this: mut<URL>, value: string): void {
        this.handle.hostname(value);
    }

    port(): string {
        return this.handle.port();
    }

    setPort(this: mut<URL>, value: string): void {
        this.handle.port(value);
    }

    pathname(): string {
        return this.handle.pathname();
    }

    setPathname(this: mut<URL>, value: string): void {
        this.handle.pathname(value);
    }

    search(): string {
        return this.handle.search();
    }

    setSearch(this: mut<URL>, value: string): void {
        this.handle.search(value);
    }

    searchParams(this: mut<URL>): mut<URLSearchParams, this> {
        return this.parameters;
    }

    hash(): string {
        return this.handle.hash();
    }

    setHash(this: mut<URL>, value: string): void {
        this.handle.hash(value);
    }

    toString(): string {
        return this.handle.toString();
    }

    toJSON(): string {
        return this.handle.toJSON();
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
        this.handle = new NativeURLSearchParams();
    }

    constructor(init: string) {
        this.handle = new NativeURLSearchParams(init);
    }

    constructor(init: Slice<URLSearchParamsEntry>) {
        const handle = new NativeURLSearchParams();
        for (const entry of init) {
            handle.append(entry.name, entry.value);
        }
        this.handle = handle;
    }

    constructor(handle: NativeURLSearchParams) {
        this.handle = handle;
    }

    append(this: mut<URLSearchParams>, name: string, value: string): void {
        this.handle.append(name, value);
    }

    delete(this: mut<URLSearchParams>, name: string): void {
        this.handle.delete(name);
    }

    get(name: string): string | null {
        return this.handle.get(name);
    }

    getAll(name: string): string[] {
        return this.handle.getAll(name);
    }

    has(name: string): boolean {
        return this.handle.has(name);
    }

    set(this: mut<URLSearchParams>, name: string, value: string): void {
        this.handle.set(name, value);
    }

    sort(this: mut<URLSearchParams>): void {
        this.handle.sort();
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
        return this.handle.toString();
    }

    forEach(callback: (entry: URLSearchParamsEntry) => void): void {
        const items = this.entries();
        for (const entry of items) {
            callback(entry);
        }
    }
}

function readParameter(item: HostParameter_Object): Parameter {
    return {
        name: item.name(),
        value: item.value()
    };
}

function readParameterList(items: HostParameter_Object[]): Parameter[] {
    let result: Parameter[] = [];
    result.reserve(items.count);
    for (const item of items) result.add(readParameter(item));
    return move(result);
}
