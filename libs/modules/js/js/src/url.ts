import { Copy, Clone } from "lang:capabilities";
import { uint32From } from "common:numbers/exact";
import {
    HostParameter_Object,
    nativeSearchParamsEntries as jsNativeSearchParamsEntries,
    nativeSearchParamsKeys,
    nativeSearchParamsValues,
} from "./url/host.js";
import type { Address } from "common:url/endpoint";
// Owns URL, URLSearchParams and URLSearchParamsEntry over the platform globals.
import { NativeURL, NativeURLSearchParams } from "./url/handles";

function nativeSearchParamsSize(params: NativeURLSearchParams): uint32 {
    return uint32From(params.size());
}
type Parameter = { name: string; value: string };
function nativeSearchParamsEntries(params: NativeURLSearchParams): Parameter[] {
    return readParameterList(jsNativeSearchParamsEntries(params));
}

function parseUrl(input: string, base: string | null): NativeURL {
    try {
        if (base === null) {
            return new NativeURL(input);
        }
        return new NativeURL(input, base);
    } catch {
        throw new Error("ERR_INVALID_URL: Invalid URL");
    }
}

export class URL implements Address, Clone {
    private readonly handle: NativeURL;

    constructor(input: string) {
        const handle = parseUrl(input, null);
        this.handle = handle;
    }

    constructor(input: string, base: string | null) {
        const handle = parseUrl(input, base);
        this.handle = handle;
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

    setHref(value: string): void {
        try {
            this.handle.href(value);
        } catch {
            throw new Error("ERR_INVALID_URL: Invalid URL");
        }
    }

    origin(): string {
        return this.handle.origin();
    }

    protocol(): string {
        return this.handle.protocol();
    }

    setProtocol(value: string): void {
        this.handle.protocol(value);
    }

    username(): string {
        return this.handle.username();
    }

    setUsername(value: string): void {
        this.handle.username(value);
    }

    password(): string {
        return this.handle.password();
    }

    setPassword(value: string): void {
        this.handle.password(value);
    }

    host(): string {
        return this.handle.host();
    }

    setHost(value: string): void {
        this.handle.host(value);
    }

    hostname(): string {
        return this.handle.hostname();
    }

    setHostname(value: string): void {
        this.handle.hostname(value);
    }

    port(): string {
        return this.handle.port();
    }

    setPort(value: string): void {
        this.handle.port(value);
    }

    pathname(): string {
        return this.handle.pathname();
    }

    setPathname(value: string): void {
        this.handle.pathname(value);
    }

    search(): string {
        return this.handle.search();
    }

    setSearch(value: string): void {
        this.handle.search(value);
    }

    searchParams(): URLSearchParams {
        return new URLSearchParams(this.handle.searchParams());
    }

    hash(): string {
        return this.handle.hash();
    }

    setHash(value: string): void {
        this.handle.hash(value);
    }
}

export class URLSearchParamsEntry implements Copy {
    readonly name: string;
    readonly value: string;

    constructor(name: string, value: string) {
        this.name = name;
        this.value = value;
    }
}

export class URLSearchParams implements Clone {
    private readonly handle: NativeURLSearchParams;

    constructor() {
        this.handle = new NativeURLSearchParams();
    }

    constructor(init: string | null) {
        this.handle = new NativeURLSearchParams(init ?? "");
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

    append(name: string, value: string): void {
        this.handle.append(name, value);
    }

    delete(name: string): void {
        this.handle.delete(name);
    }

    delete(name: string, value: string): void {
        this.handle.delete(name, value);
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

    has(name: string, value: string): boolean {
        return this.handle.has(name, value);
    }

    set(name: string, value: string): void {
        this.handle.set(name, value);
    }

    sort(): void {
        this.handle.sort();
    }

    size(): uint32 {
        return nativeSearchParamsSize(this.handle);
    }

    entries(): URLSearchParamsEntry[] {
        let result: URLSearchParamsEntry[] = [];
        for (const entry of nativeSearchParamsEntries(this.handle)) {
            result.push(new URLSearchParamsEntry(entry.name, entry.value));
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
        value: item.value(),
    };
}

function readParameterList(items: HostParameter_Object[]): Parameter[] {
    let result: Parameter[] = [];
    result.reserve(items.len());
    for (const item of items) {
        result.push(readParameter(item));
    }
    return move(result);
}
