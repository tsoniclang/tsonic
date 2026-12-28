import {
    HostLegacyParseRecord,
    HostLegacyParseRecord_Object,
    HostQueryRecord,
    HostQueryRecord_Object,
    decodeAuthComponentNative,
    fileURLToPathNative,
    formatLegacyNative as jsFormatLegacyNative,
    paramsEntriesNative as jsParamsEntriesNative,
    paramsToStringNative,
    parseLegacyNative as jsParseLegacyNative
} from "./url/host.js";
import type { Address } from "common:url/endpoint";
import {
    domainToASCII as nodeDomainToASCII,
    domainToUnicode as nodeDomainToUnicode,
    pathToFileURL as nodePathToFileURL,
    resolve as nodeResolve
} from "url";
import {
    URL as NodeURL,
    URLSearchParams as NodeURLSearchParams
} from "url";
import { HttpUrlOptions, LegacyUrl, QueryEntry } from "./url/parts";
import {
    invalidUrlError,
    makeNodeSearchParams,
    makeNodeURL,
    searchParamsFromRecords,
    toQueryEntries,
    URLHandle,
    URLSearchParamsHandle
} from "./url/params";
import type { LegacyParseRecord, QueryRecord } from "./url/params";

export { HttpUrlOptions, LegacyUrl, QueryEntry } from "./url/parts";

function paramsEntriesNative(params: NodeURLSearchParams): QueryRecord[] {
    return readQueryRecordList(jsParamsEntriesNative(params));
}

function parseLegacyNative(input: string, parseQueryString: boolean): LegacyParseRecord {
    return readLegacyParseRecord(jsParseLegacyNative(input, parseQueryString));
}
function formatLegacyNative(url: LegacyParseRecord): string {
    return jsFormatLegacyNative(sendLegacyParseRecord(url));
}

export class URLSearchParams implements Copyable {
    private readonly native: NodeURLSearchParams;

    constructor() {
        this.native = new NodeURLSearchParams();
    }

    constructor(init: string | null) {
        const native = makeNodeSearchParams(init);
        this.native = move(native);
    }

    constructor(handle: owned<URLSearchParamsHandle>) {
        this.native = handle.value;
    }

    append(name: string, value: string): void {
        this.native.append(name, value);
    }

    delete(name: string): void {
        this.native.delete(name);
    }

    delete(name: string, value: string): void {
        this.native.delete(name, value);
    }

    get(name: string): string | null {
        return this.native.get(name);
    }

    getAll(name: string): string[] {
        return this.native.getAll(name);
    }

    has(name: string): boolean {
        return this.native.has(name);
    }

    has(name: string, value: string): boolean {
        return this.native.has(name, value);
    }

    set(name: string, value: string): void {
        this.native.set(name, value);
    }

    sort(): void {
        this.native.sort();
    }

    size(): uint32 {
        return uint32(this.native.size());
    }

    toString(): string {
        return paramsToStringNative(this.native);
    }

    keys(): string[] {
        const records = paramsEntriesNative(this.native);
        let result: string[] = [];
        for (const record of records) {
            result.add(record.name);
        }
        return move(result);
    }

    values(): string[] {
        const records = paramsEntriesNative(this.native);
        let result: string[] = [];
        for (const record of records) {
            result.add(record.value);
        }
        return move(result);
    }

    entries(): QueryEntry[] {
        const records = paramsEntriesNative(this.native);
        return toQueryEntries(records);
    }
}

export class URL implements Address, Copyable {
    private readonly native: NodeURL;

    constructor(input: string) {
        this.native = makeNodeURL(input, null);
    }

    constructor(input: string, base: string | null) {
        const native = makeNodeURL(input, base);
        this.native = move(native);
    }

    constructor(handle: owned<URLHandle>) {
        this.native = handle.value;
    }

    static canParse(input: string): boolean {
        return NodeURL.canParse(input);
    }

    static canParse(input: string, base: string): boolean {
        return NodeURL.canParse(input, base);
    }

    static parse(input: string): URL | null {
        const native = NodeURL.parse(input);
        if (native === null) return null;
        const handle: URLHandle = { value: native };
        return new URL(move(handle));
    }

    static parse(input: string, base: string): URL | null {
        const native = NodeURL.parse(input, base);
        if (native === null) return null;
        const handle: URLHandle = { value: native };
        return new URL(move(handle));
    }

    origin(): string {
        return this.native.origin();
    }

    searchParams(): URLSearchParams {
        const nativeParams = this.native.searchParams();
        const handle: URLSearchParamsHandle = { value: move(nativeParams) };
        return new URLSearchParams(move(handle));
    }

    href(): string {
        return this.native.href();
    }

    setHref(value: string): void {
        try {
            this.native.href(value);
        } catch (error) {
            throw invalidUrlError(error);
        }
    }

    protocol(): string {
        return this.native.protocol();
    }

    setProtocol(value: string): void {
        this.native.protocol(value);
    }

    username(): string {
        return this.native.username();
    }

    setUsername(value: string): void {
        this.native.username(value);
    }

    password(): string {
        return this.native.password();
    }

    setPassword(value: string): void {
        this.native.password(value);
    }

    host(): string {
        return this.native.host();
    }

    setHost(value: string): void {
        this.native.host(value);
    }

    hostname(): string {
        return this.native.hostname();
    }

    setHostname(value: string): void {
        this.native.hostname(value);
    }

    port(): string {
        return this.native.port();
    }

    setPort(value: string): void {
        this.native.port(value);
    }

    pathname(): string {
        return this.native.pathname();
    }

    setPathname(value: string): void {
        this.native.pathname(value);
    }

    search(): string {
        return this.native.search();
    }

    setSearch(value: string): void {
        this.native.search(value);
    }

    hash(): string {
        return this.native.hash();
    }

    setHash(value: string): void {
        this.native.hash(value);
    }

    toString(): string {
        return this.native.href();
    }

    toJSON(): string {
        return this.native.href();
    }
}

export function fileURLToPath(url: string): string {
    return fileURLToPathNative(url);
}

export function fileURLToPath(url: URL): string {
    return fileURLToPathNative(url.href());
}

export function domainToASCII(domain: string): string {
    return nodeDomainToASCII(domain);
}

export function domainToUnicode(domain: string): string {
    return nodeDomainToUnicode(domain);
}

export function format(url: LegacyUrl): string {
    let query: QueryRecord[] = [];
    if (url.query !== null) {
        for (const entry of url.query.entries()) {
            query.add({ name: entry.name, value: entry.value });
        }
    }
    return formatLegacyNative({
        protocol: url.protocol, slashes: url.slashes, auth: url.auth, host: url.host,
        port: url.port, hostname: url.hostname, hash: url.hash, search: url.search,
        query: move(query), pathname: url.pathname, path: url.path, href: url.href
    });
}

export function parse(input: string): LegacyUrl {
    return parse(input, false);
}

export function parse(input: string, parseQueryString: boolean): LegacyUrl {
    const parsed = parseLegacyNative(input, parseQueryString);
    let query: URLSearchParams | null = null;
    if (parseQueryString) {
        const handle = searchParamsFromRecords(parsed.query);
        query = new URLSearchParams(move(handle));
    }
    return new LegacyUrl(
        parsed.protocol,
        parsed.slashes,
        parsed.auth,
        parsed.host,
        parsed.port,
        parsed.hostname,
        parsed.hash,
        parsed.search,
        query,
        parsed.pathname,
        parsed.path,
        parsed.href
    );
}

export function pathToFileURL(path: string): URL {
    const native = nodePathToFileURL(path);
    const handle: URLHandle = { value: move(native) };
    return new URL(move(handle));
}

export function resolve(from: string, to: string): string {
    return nodeResolve(from, to);
}

export function urlToHttpOptions(url: URL): HttpUrlOptions {
    const username = url.username();
    const password = url.password();
    let auth: string | null = null;
    if (!username.isEmpty || !password.isEmpty) {
        auth = decodeAuthComponentNative(username) + ":" + decodeAuthComponentNative(password);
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
    const from = hostname.start.after("[");
    if (from === null) return hostname;
    return hostname.slice(from, hostname.end.previous() ?? hostname.end);
}

function readQueryRecord(item: HostQueryRecord_Object): QueryRecord {
    return {
        name: item.name(),
        value: item.value()
    };
}

function readQueryRecordList(items: HostQueryRecord_Object[]): QueryRecord[] {
    let result: QueryRecord[] = [];
    result.reserve(items.count);
    for (const item of items) result.add(readQueryRecord(item));
    return move(result);
}

function readLegacyParseRecord(item: HostLegacyParseRecord_Object): LegacyParseRecord {
    return {
        protocol: item.protocol(),
        slashes: item.slashes(),
        auth: item.auth(),
        host: item.host(),
        port: item.port(),
        hostname: item.hostname(),
        hash: item.hash(),
        search: item.search(),
        query: readQueryRecordList(item.query()),
        pathname: item.pathname(),
        path: item.path(),
        href: item.href()
    };
}

function sendQueryRecord(item: QueryRecord): HostQueryRecord {
    return new HostQueryRecord(
        item.name,
        item.value
    );
}

function sendQueryRecordList(items: QueryRecord[]): HostQueryRecord[] {
    let result: HostQueryRecord[] = [];
    result.reserve(items.count);
    for (const item of items) result.add(sendQueryRecord(item));
    return move(result);
}

function sendLegacyParseRecord(item: LegacyParseRecord): HostLegacyParseRecord {
    return new HostLegacyParseRecord(
        item.protocol,
        item.slashes,
        item.auth,
        item.host,
        item.port,
        item.hostname,
        item.hash,
        item.search,
        sendQueryRecordList(item.query),
        item.pathname,
        item.path,
        item.href
    );
}
