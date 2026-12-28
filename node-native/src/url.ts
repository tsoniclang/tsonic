import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
import { parseUrl, required, relative, origin } from "common:url/parser";
import { Parameters, standalone } from "common:url/params";
import { UrlRecord, hostText, pathText, serialize } from "common:url/record";
import type { Address } from "common:url/endpoint";
import {
    setHash, setHost, setPassword, setPathname, setPort, setProtocol, setUsername
} from "common:url/setters";

import { formatLegacy, parseLegacy, resolveLegacy, decodeComponent } from "./url/legacy";
import { cleaned } from "common:url/authority";
import { parseHost, unicodeHost } from "common:url/address";
import { addEscape } from "common:text/hex";
import { textOfBytes } from "common:url/percent";
import { resolve as resolvePath } from "./path";
import { Document, document, sharedList } from "./url/params";
import { HttpUrlOptions, LegacyUrl, QueryEntry } from "./url/parts";
export { QueryEntry, HttpUrlOptions, LegacyUrl } from "./url/parts";

export class URLSearchParams implements Copyable {
    private readonly state: Shared<Mutex<Parameters>>;

    constructor() { this.state = sharedList(new Parameters([], null)); }
    constructor(init: string | null) { this.state = sharedList(new Parameters(standalone(init ?? ""), null)); }
    constructor(state: owned<Shared<Mutex<Parameters>>>) { this.state = move(state); }

    append(name: string, value: string): void {
        using guard = this.state.value.lock();
        guard.value.append(name, value);
    }

    delete(name: string): void {
        using guard = this.state.value.lock();
        guard.value.remove(name, null);
    }

    delete(name: string, value: string): void {
        using guard = this.state.value.lock();
        guard.value.remove(name, value);
    }

    get(name: string): string | null {
        using guard = this.state.value.lock();
        return guard.value.get(name);
    }

    getAll(name: string): string[] {
        using guard = this.state.value.lock();
        return guard.value.getAll(name);
    }

    has(name: string): boolean {
        using guard = this.state.value.lock();
        return guard.value.has(name, null);
    }

    has(name: string, value: string): boolean {
        using guard = this.state.value.lock();
        return guard.value.has(name, value);
    }

    set(name: string, value: string): void {
        using guard = this.state.value.lock();
        guard.value.set(name, value);
    }

    sort(): void {
        using guard = this.state.value.lock();
        guard.value.sort();
    }

    size(): uint32 {
        using guard = this.state.value.lock();
        return guard.value.size();
    }

    keys(): string[] {
        using guard = this.state.value.lock();
        return guard.value.keys();
    }

    values(): string[] {
        using guard = this.state.value.lock();
        return guard.value.values();
    }

    toString(): string {
        using guard = this.state.value.lock();
        return guard.value.toString();
    }

    entries(): QueryEntry[] {
        let result: QueryEntry[] = [];
        using guard = this.state.value.lock();
        result.reserve(guard.value.size());
        for (const entry of guard.value.list) result.add(new QueryEntry(entry.name, entry.value));
        return move(result);
    }
}

export class URL implements Address, Copyable {
    private readonly state: Shared<Mutex<Document>>;

    constructor(input: string) {
        this.state = document(required(input, null));
    }

    constructor(input: string, base: string | null) {
        if (base === null) this.state = document(required(input, null));
        else this.state = document(required(input, required(base, null)));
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

    href(): string {
        using guard = this.state.value.lock();
        return serialize(guard.value.record, guard.value.query());
    }

    setHref(value: string): void {
        const record = required(value, null);
        using guard = this.state.value.lock();
        guard.value.href(move(record));
    }

    searchParams(): URLSearchParams {
        using guard = this.state.value.lock();
        return new URLSearchParams(copy(guard.value.parameters));
    }

    origin(): string {
        using guard = this.state.value.lock();
        return origin(guard.value.record);
    }

    protocol(): string {
        using guard = this.state.value.lock();
        return guard.value.record.scheme + ":";
    }

    username(): string {
        using guard = this.state.value.lock();
        return guard.value.record.username;
    }

    password(): string {
        using guard = this.state.value.lock();
        return guard.value.record.password;
    }

    hostname(): string {
        using guard = this.state.value.lock();
        return guard.value.record.host ?? "";
    }

    host(): string {
        using guard = this.state.value.lock();
        return hostText(guard.value.record);
    }

    pathname(): string {
        using guard = this.state.value.lock();
        return pathText(guard.value.record);
    }

    port(): string {
        using guard = this.state.value.lock();
        const value = guard.value.record.port;
        return value === null ? "" : `${value}`;
    }

    search(): string {
        using guard = this.state.value.lock();
        const query = guard.value.query() ?? "";
        return query.isEmpty ? "" : "?" + query;
    }

    hash(): string {
        using guard = this.state.value.lock();
        const fragment = guard.value.record.fragment ?? "";
        return fragment.isEmpty ? "" : "#" + fragment;
    }

    setSearch(value: string): void {
        using guard = this.state.value.lock();
        guard.value.search(value);
    }

    setProtocol(value: string): void {
        using guard = this.state.value.lock();
        setProtocol(guard.value.record, value);
    }

    setUsername(value: string): void {
        using guard = this.state.value.lock();
        setUsername(guard.value.record, value);
    }

    setPassword(value: string): void {
        using guard = this.state.value.lock();
        setPassword(guard.value.record, value);
    }

    setHost(value: string): void {
        using guard = this.state.value.lock();
        setHost(guard.value.record, value, false);
    }

    setHostname(value: string): void {
        using guard = this.state.value.lock();
        setHost(guard.value.record, value, true);
    }

    setPort(value: string): void {
        using guard = this.state.value.lock();
        setPort(guard.value.record, value);
    }

    setPathname(value: string): void {
        using guard = this.state.value.lock();
        setPathname(guard.value.record, value);
    }

    setHash(value: string): void {
        using guard = this.state.value.lock();
        setHash(guard.value.record, value);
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
