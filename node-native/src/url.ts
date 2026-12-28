import { parseUrl } from "./url/parser";
import { URLSearchParamsEntry, parseForm, writeForm } from "./url/query";
import { removeName, setName, sortByName } from "./url/list";
import { UrlRecord, hostText, originText, pathText, serializePath } from "./url/record";
import {
    setHash, setHost, setPassword, setPathname, setPort, setProtocol, setSearch, setUsername
} from "./url/setters";

import { formatLegacy, parseLegacy, resolveLegacy, decodeComponent } from "./url/legacy";
import { cleaned } from "./url/authority";
import { parseHost, unicodeHost } from "./url/host";
import { addEscape } from "common:text/hex";
import { textOfBytes } from "./url/percent";
import { resolve as resolvePath } from "./path";
import { Authority, Location, URLHandle, URLSearchParamsHandle } from "./url/params";
import { HttpUrlOptions, LegacyUrl, QueryEntry } from "./url/parts";
export { QueryEntry, HttpUrlOptions, LegacyUrl } from "./url/parts";

function pairs(entries: Slice<URLSearchParamsEntry>): string[] {
    let items: string[] = [];
    items.reserve(2 * entries.count);
    for (const entry of entries) {
        items.add(entry.name);
        items.add(entry.value);
    }
    return move(items);
}

function parameters(text: string): string[] {
    const start = text.start.after("?") ?? text.start;
    return pairs(parseForm(text.slice(start)));
}

export class URLSearchParams implements Copyable {
    private readonly native: URLSearchParamsHandle;

    constructor() { this.native = new URLSearchParamsHandle([]); }
    constructor(init: string | null) { this.native = new URLSearchParamsHandle(parameters(init ?? "")); }
    constructor(handle: owned<URLSearchParamsHandle>) { this.native = move(handle); }

    private records(): URLSearchParamsEntry[] {
        let result: URLSearchParamsEntry[] = [];
        result.reserve(this.size());
        for (let i: uint32 = 0; i < this.size(); i += 1) {
            result.add(new URLSearchParamsEntry(this.native.name(i), this.native.value(i)));
        }
        return move(result);
    }

    append(name: string, value: string): void { this.native.append(name, value); }

    delete(name: string): void {
        let entries = this.records();
        removeName(entries, name);
        this.native.replace(pairs(entries), true);
    }

    delete(name: string, value: string): void {
        let entries = this.records();
        let i: uint32 = 0;
        while (i < entries.count) {
            if (entries[i].name === name && entries[i].value === value) entries.remove(i);
            else i += 1;
        }
        this.native.replace(pairs(entries), true);
    }

    get(name: string): string | null {
        for (let i: uint32 = 0; i < this.size(); i += 1) {
            if (this.native.name(i) === name) return this.native.value(i);
        }
        return null;
    }

    getAll(name: string): string[] {
        let result: string[] = [];
        for (let i: uint32 = 0; i < this.size(); i += 1) {
            if (this.native.name(i) === name) result.add(this.native.value(i));
        }
        return move(result);
    }

    has(name: string): boolean {
        for (let i: uint32 = 0; i < this.size(); i += 1) if (this.native.name(i) === name) return true;
        return false;
    }

    has(name: string, value: string): boolean {
        for (let i: uint32 = 0; i < this.size(); i += 1) {
            if (this.native.name(i) === name && this.native.value(i) === value) return true;
        }
        return false;
    }

    set(name: string, value: string): void {
        let entries = this.records();
        setName(entries, name, value);
        this.native.replace(pairs(entries), true);
    }

    sort(): void {
        let entries = this.records();
        sortByName(entries);
        this.native.replace(pairs(entries), true);
    }

    size(): uint32 { return this.native.count(); }
    toString(): string { return writeForm(this.records()); }

    keys(): string[] {
        let result: string[] = [];
        result.reserve(this.size());
        for (let i: uint32 = 0; i < this.size(); i += 1) result.add(this.native.name(i));
        return move(result);
    }

    values(): string[] {
        let result: string[] = [];
        result.reserve(this.size());
        for (let i: uint32 = 0; i < this.size(); i += 1) result.add(this.native.value(i));
        return move(result);
    }

    entries(): QueryEntry[] {
        let result: QueryEntry[] = [];
        result.reserve(this.size());
        for (let i: uint32 = 0; i < this.size(); i += 1) {
            result.add(new QueryEntry(this.native.name(i), this.native.value(i)));
        }
        return move(result);
    }
}

function required(input: string, base: UrlRecord | null): UrlRecord {
    const parsed = parseUrl(input, base);
    if (parsed === null) throw new Error("ERR_INVALID_URL: Invalid URL");
    return move(parsed);
}

function refreshed(handle: URLHandle, query: string | null): string[] {
    if (handle.parameters() === null) return [];
    return pairs(parseForm(query ?? ""));
}

function replace(handle: URLHandle, record: UrlRecord): void {
    const origin = new Authority(record.scheme, record.username, record.password, record.host, record.port);
    const location = new Location(pathText(record), record.opaque !== null, record.query, record.fragment,
        refreshed(handle, record.query));
    handle.replace(move(origin), move(location));
}

export class URL implements Copyable {
    private readonly native: URLHandle;

    constructor(input: string) {
        this.native = new URLHandle();
        replace(this.native, required(input, null));
    }

    constructor(input: string, base: string | null) {
        this.native = new URLHandle();
        if (base === null) replace(this.native, required(input, null));
        else replace(this.native, required(input, required(base, null)));
    }

    constructor(handle: owned<URLHandle>) { this.native = move(handle); }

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

    private authority(): UrlRecord {
        let url = new UrlRecord(this.native.scheme());
        url.username = this.native.username();
        url.password = this.native.password();
        url.host = this.native.host();
        url.port = this.native.port();
        if (this.native.opaque()) url.opaque = "";
        return move(url);
    }

    private save(url: UrlRecord): void {
        this.native.setAuthority(new Authority(url.scheme, url.username, url.password, url.host, url.port));
    }

    private query(): string | null {
        const handle = this.native.parameters();
        if (handle === null || !handle.changed()) return this.native.query();
        if (handle.count() === 0) return null;
        return new URLSearchParams(move(handle)).toString();
    }

    href(): string {
        let url = this.authority();
        url.fragment = this.native.fragment();
        return serializePath(url, this.query(), this.native.path());
    }

    setHref(value: string): void { replace(this.native, required(value, null)); }

    origin(): string {
        if (this.native.scheme() === "blob") {
            const inner = parseUrl(this.pathname(), null);
            if (inner !== null && (inner.scheme === "http" || inner.scheme === "https")) return originText(inner);
        }
        return originText(this.authority());
    }

    searchParams(): URLSearchParams {
        const current = this.native.parameters();
        if (current !== null) return new URLSearchParams(move(current));
        return new URLSearchParams(this.native.attach(pairs(parseForm(this.native.query() ?? ""))));
    }

    protocol(): string { return this.native.scheme() + ":"; }
    username(): string { return this.native.username(); }
    password(): string { return this.native.password(); }
    hostname(): string { return this.native.host() ?? ""; }
    host(): string { return hostText(this.authority()); }

    port(): string {
        const value = this.native.port();
        return value === null ? "" : `${value}`;
    }

    pathname(): string { return this.native.path(); }

    search(): string {
        const query = this.query() ?? "";
        return query.isEmpty ? "" : "?" + query;
    }

    hash(): string {
        const fragment = this.native.fragment() ?? "";
        return fragment.isEmpty ? "" : "#" + fragment;
    }

    setProtocol(value: string): void {
        let url = this.authority();
        setProtocol(url, value);
        this.save(url);
    }

    setUsername(value: string): void {
        let url = this.authority();
        setUsername(url, value);
        this.save(url);
    }

    setPassword(value: string): void {
        let url = this.authority();
        setPassword(url, value);
        this.save(url);
    }

    setHost(value: string): void {
        let url = this.authority();
        setHost(url, value, false);
        this.save(url);
    }

    setHostname(value: string): void {
        let url = this.authority();
        setHost(url, value, true);
        this.save(url);
    }

    setPort(value: string): void {
        let url = this.authority();
        setPort(url, value);
        this.save(url);
    }

    setPathname(value: string): void {
        if (this.native.opaque()) return;
        let url = new UrlRecord(this.native.scheme());
        url.host = this.native.host();
        setPathname(url, value);
        this.native.setPath(pathText(url));
    }

    setSearch(value: string): void {
        let url = new UrlRecord(this.native.scheme());
        setSearch(url, value);
        this.native.setQuery(url.query, refreshed(this.native, url.query));
    }

    setHash(value: string): void {
        let url = new UrlRecord(this.native.scheme());
        setHash(url, value);
        this.native.setFragment(url.fragment);
    }

    toString(): string { return this.href(); }
    toJSON(): string { return this.href(); }
}

export function domainToASCII(domain: string): string {
    const input = cleaned(domain, false);
    let end: uint32 = 0;
    while (end < input.count && input[end] !== "/".code && input[end] !== "\\".code &&
        input[end] !== "?".code && input[end] !== "#".code) end += 1;
    return parseHost(input.slice(0, end), false) ?? "";
}

export function domainToUnicode(domain: string): string {
    return unicodeHost(domainToASCII(domain));
}

export function urlToHttpOptions(url: URL): HttpUrlOptions {
    const username = url.username();
    const password = url.password();
    let auth: string | null = null;
    if (!username.isEmpty || !password.isEmpty) {
        auth = decodeComponent(username) + ":" + decodeComponent(password);
    }
    return new HttpUrlOptions(
        url.protocol(),
        stripHostnameBrackets(url.hostname()),
        url.port(),
        url.pathname() + url.search(),
        auth
    );
}

function stripHostnameBrackets(hostname: string): string {
    if (!hostname.startsWith("[") || !hostname.endsWith("]")) {
        return hostname;
    }
    const open = hostname.find("[");
    if (open === null) {
        return hostname;
    }
    const from = open.next();
    if (from === null) {
        return hostname;
    }
    const close = hostname.findLast("]");
    if (close === null || !(from < close)) {
        return hostname;
    }
    return hostname.slice(from, close);
}

export function fileURLToPath(url: string): string { return fileURLToPath(new URL(url)); }

export function fileURLToPath(url: URL): string {
    if (url.protocol() !== "file:") throw new Error("ERR_INVALID_URL_SCHEME: The URL must be of scheme file");
    if (!url.hostname().isEmpty) throw new Error("ERR_INVALID_FILE_URL_HOST: File URL host must be localhost or empty");
    const path = url.pathname();
    if (path.contains("%2f") || path.contains("%2F")) {
        throw new Error("ERR_INVALID_FILE_URL_PATH: File URL path must not include encoded / characters");
    }
    return decodeComponent(path);
}

export function pathToFileURL(path: string): URL {
    const absolute = resolvePath(path);
    let out: uint8[] = [];
    for (const b of absolute.toBytes()) {
        if (b <= 0x20 || b === 0x22 || b === 0x23 || b === 0x25 || b === 0x3C || b === 0x3E || b === 0x3F ||
            (b >= 0x5B && b <= 0x5E) || b === 0x60 || b >= 0x7B) addEscape(out, b);
        else out.add(b);
    }
    if (path.endsWith("/") && !absolute.endsWith("/")) out.add(0x2F);
    return new URL("file://" + textOfBytes(out));
}

export function parse(input: string): LegacyUrl { return parseLegacy(input, false); }
export function parse(input: string, parseQueryString: boolean): LegacyUrl { return parseLegacy(input, parseQueryString); }
export function format(url: LegacyUrl): string { return formatLegacy(url); }
export function resolve(from: string, to: string): string { return resolveLegacy(from, to); }
