import { Atomic } from "lang:threads";
import { parseUrl, required, relative, origin } from "common:url/parser";
import { URLSearchParamsEntry, parseForm } from "common:url/query";
import { Parameters, standalone } from "common:url/params";
import { UrlRecord, hostText, pathText, serialize } from "common:url/record";
import type { Address } from "common:url/endpoint";
import {
    setHash, setHost, setPassword, setPathname, setPort, setProtocol, setSearch, setUsername
} from "common:url/setters";

export { URLSearchParamsEntry } from "common:url/query";

// The URL and its live list share only the change bit.
class NativeURLSearchParams {
    readonly query: string | null;
    readonly changed: Shared<Atomic<boolean>>;

    constructor(query: string | null) {
        this.query = query;
        this.changed = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
    }
}

export class URL implements Address {
    private record: UrlRecord;
    private parameters: URLSearchParams;
    private changed: Shared<Atomic<boolean>>;

    constructor(input: string) {
        const record = required(input, null);
        const handle = new NativeURLSearchParams(record.query);
        this.changed = copy(handle.changed);
        this.parameters = new URLSearchParams(handle);
        this.record = move(record);
    }

    constructor(input: string, base: string) {
        const record = required(input, required(base, null));
        const handle = new NativeURLSearchParams(record.query);
        this.changed = copy(handle.changed);
        this.parameters = new URLSearchParams(handle);
        this.record = move(record);
    }

    static canParse(input: string): boolean {
        return parseUrl(input, null) !== null;
    }

    static canParse(input: string, base: string): boolean {
        return relative(input, base);
    }

    static parse(input: string): URL | null {
        try { return new URL(input); }
        catch (error) {
            if (error.message.startsWith("ERR_INVALID_URL:")) return null;
            throw move(error);
        }
    }

    static parse(input: string, base: string): URL | null {
        try { return new URL(input, base); }
        catch (error) {
            if (error.message.startsWith("ERR_INVALID_URL:")) return null;
            throw move(error);
        }
    }

    private query(): string | null {
        if (!this.changed.value.load()) return this.record.query;
        return this.parameters.size() === 0 ? null : this.parameters.toString();
    }

    private refresh(this: mut<URL>): void {
        const handle = new NativeURLSearchParams(this.record.query);
        this.changed = copy(handle.changed);
        this.parameters = new URLSearchParams(handle);
    }

    href(): string { return serialize(this.record, this.query()); }

    setHref(this: mut<URL>, value: string): void {
        this.record = required(value, null);
        this.refresh();
    }

    origin(): string { return origin(this.record); }

    protocol(): string { return this.record.scheme + ":"; }
    setProtocol(this: mut<URL>, value: string): void { setProtocol(this.record, value); }
    username(): string { return this.record.username; }
    setUsername(this: mut<URL>, value: string): void { setUsername(this.record, value); }
    password(): string { return this.record.password; }
    setPassword(this: mut<URL>, value: string): void { setPassword(this.record, value); }
    host(): string { return hostText(this.record); }
    setHost(this: mut<URL>, value: string): void { setHost(this.record, value, false); }
    hostname(): string { return this.record.host ?? ""; }
    setHostname(this: mut<URL>, value: string): void { setHost(this.record, value, true); }

    port(): string {
        const value = this.record.port;
        return value === null ? "" : `${value}`;
    }

    setPort(this: mut<URL>, value: string): void { setPort(this.record, value); }
    pathname(): string { return pathText(this.record); }
    setPathname(this: mut<URL>, value: string): void { setPathname(this.record, value); }

    search(): string {
        const text = this.query() ?? "";
        return text.isEmpty ? "" : "?" + text;
    }

    setSearch(this: mut<URL>, value: string): void {
        setSearch(this.record, value);
        this.refresh();
    }

    searchParams(this: mut<URL>): mut<URLSearchParams, this> { return this.parameters; }

    hash(): string {
        const text = this.record.fragment ?? "";
        return text.isEmpty ? "" : "#" + text;
    }

    setHash(this: mut<URL>, value: string): void { setHash(this.record, value); }
    toString(): string { return this.href(); }
    toJSON(): string { return this.href(); }
}

export class URLSearchParams {
    private entriesState: Parameters;

    constructor() { this.entriesState = new Parameters([], null); }
    constructor(init: string) { this.entriesState = new Parameters(standalone(init), null); }
    constructor(init: Slice<URLSearchParamsEntry>) { this.entriesState = new Parameters([...init], null); }

    constructor(handle: NativeURLSearchParams) {
        this.entriesState = new Parameters(parseForm(handle.query ?? ""), handle.changed);
    }

    append(this: mut<URLSearchParams>, name: string, value: string): void { this.entriesState.append(name, value); }
    delete(this: mut<URLSearchParams>, name: string): void { this.entriesState.remove(name, null); }
    get(name: string): string | null { return this.entriesState.get(name); }
    getAll(name: string): string[] { return this.entriesState.getAll(name); }
    has(name: string): boolean { return this.entriesState.has(name, null); }
    set(this: mut<URLSearchParams>, name: string, value: string): void { this.entriesState.set(name, value); }
    sort(this: mut<URLSearchParams>): void { this.entriesState.sort(); }
    size(): uint32 { return this.entriesState.size(); }
    keys(): string[] { return this.entriesState.keys(); }
    values(): string[] { return this.entriesState.values(); }
    toString(): string { return this.entriesState.toString(); }

    entries(): URLSearchParamsEntry[] { return [...this.entriesState.list]; }

    forEach(callback: (entry: URLSearchParamsEntry) => void): void {
        for (const entry of this.entriesState.list) callback(entry);
    }
}
