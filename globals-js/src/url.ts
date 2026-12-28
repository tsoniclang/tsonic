import { uint32From } from "common:numbers/exact";
import {
    HostParameter_Object,
    nativeCreateURL,
    nativeCreateURLSearchParamsEmpty,
    nativeCreateURLSearchParamsText,
    nativeCreateURLWithBase,
    nativeSearchParamsAppend,
    nativeSearchParamsDelete,
    nativeSearchParamsEntries as jsNativeSearchParamsEntries,
    nativeSearchParamsGet,
    nativeSearchParamsGetAll,
    nativeSearchParamsHas,
    nativeSearchParamsKeys,
    nativeSearchParamsSet,
    nativeSearchParamsSize as jsNativeSearchParamsSize,
    nativeSearchParamsSort,
    nativeSearchParamsToString,
    nativeSearchParamsValues,
    nativeURLCanParse,
    nativeURLCanParseWithBase,
    nativeURLHash,
    nativeURLHost,
    nativeURLHostname,
    nativeURLHref,
    nativeURLOrigin,
    nativeURLPassword,
    nativeURLPathname,
    nativeURLPort,
    nativeURLProtocol,
    nativeURLSearch,
    nativeURLSearchParams,
    nativeURLSetHash,
    nativeURLSetHost,
    nativeURLSetHostname,
    nativeURLSetHref,
    nativeURLSetPassword,
    nativeURLSetPathname,
    nativeURLSetPort,
    nativeURLSetProtocol,
    nativeURLSetSearch,
    nativeURLSetUsername,
    nativeURLToJSON,
    nativeURLToString,
    nativeURLUsername
} from "./url/host.js";
import type { Address } from "common:url/endpoint";
// Owns URL, URLSearchParams and URLSearchParamsEntry over the platform globals.
import type { NativeURL, NativeURLSearchParams } from "./url/handles";

function nativeSearchParamsSize(params: NativeURLSearchParams): uint32 {
    return uint32From(jsNativeSearchParamsSize(params));
}
type Parameter = { name: string, value: string };
function nativeSearchParamsEntries(params: NativeURLSearchParams): Parameter[] {
    return readParameterList(jsNativeSearchParamsEntries(params));
}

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
