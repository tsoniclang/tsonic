import { parseUrl } from "./url/parser";
import { URLSearchParamsEntry, parseForm, writeForm } from "./url/query";
import { removeName, setName, sortByName } from "./url/list";
import { UrlRecord, hostText, originText, pathText, serialize } from "./url/record";
import {
    setHash, setHost, setPassword, setPathname, setPort, setProtocol, setSearch, setUsername
} from "./url/setters";

export { URLSearchParamsEntry } from "./url/query";

function required(input: string, base: UrlRecord | null): UrlRecord {
    const parsed = parseUrl(input, base);
    if (parsed === null) throw new Error("ERR_INVALID_URL: Invalid URL");
    return move(parsed);
}

// The URL and its live list share only the change bit.
class NativeURLSearchParams {
    readonly query: string | null;
    readonly changed: Shared<Atomic<boolean>>;

    constructor(query: string | null) {
        this.query = query;
        this.changed = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
    }
}

export class URL {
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
        const parsed = parseUrl(base, null);
        return parsed !== null && parseUrl(input, parsed) !== null;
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

    origin(): string {
        if (this.record.scheme === "blob") {
            const inner = parseUrl(pathText(this.record), null);
            if (inner !== null && (inner.scheme === "http" || inner.scheme === "https")) return originText(inner);
        }
        return originText(this.record);
    }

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
    private list: URLSearchParamsEntry[];
    private readonly changed: Shared<Atomic<boolean>> | null;

    constructor() {
        this.list = [];
        this.changed = null;
    }

    constructor(init: string) {
        const start = init.start.after("?") ?? init.start;
        this.list = parseForm(init.slice(start));
        this.changed = null;
    }

    constructor(init: Slice<URLSearchParamsEntry>) {
        this.list = [...init];
        this.changed = null;
    }

    constructor(handle: NativeURLSearchParams) {
        this.list = parseForm(handle.query ?? "");
        this.changed = copy(handle.changed);
    }

    private edited(): void {
        const flag: borrow<Shared<Atomic<boolean>> | null> = this.changed;
        if (flag !== null) flag.value.store(true);
    }

    append(this: mut<URLSearchParams>, name: string, value: string): void {
        this.list.add(new URLSearchParamsEntry(name, value));
        this.edited();
    }

    delete(this: mut<URLSearchParams>, name: string): void {
        removeName(this.list, name);
        this.edited();
    }

    get(name: string): string | null {
        for (const entry of this.list) if (entry.name === name) return entry.value;
        return null;
    }

    getAll(name: string): string[] {
        let values: string[] = [];
        for (const entry of this.list) if (entry.name === name) values.add(entry.value);
        return move(values);
    }

    has(name: string): boolean { return this.get(name) !== null; }

    set(this: mut<URLSearchParams>, name: string, value: string): void {
        setName(this.list, name, value);
        this.edited();
    }

    sort(this: mut<URLSearchParams>): void {
        sortByName(this.list);
        this.edited();
    }

    size(): uint32 { return this.list.count; }
    entries(): URLSearchParamsEntry[] {
        return [...this.list];
    }

    keys(): string[] {
        let keys: string[] = [];
        for (const entry of this.list) keys.add(entry.name);
        return move(keys);
    }

    values(): string[] {
        let values: string[] = [];
        for (const entry of this.list) values.add(entry.value);
        return move(values);
    }

    toString(): string { return writeForm(this.list); }

    forEach(callback: (entry: URLSearchParamsEntry) => void): void {
        for (const entry of this.list) callback(entry);
    }
}
