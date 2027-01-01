import { after, previous, end, isEmpty, slice, start } from "common:text";
import { URL, URLSearchParams, URLSearchParamsEntry } from "js:url";
import {
    HostFormatFields,
    HostLegacyParseRecord_Object,
    HostQueryRecord,
    ReceivedQuery_Object,
    decodeAuthComponentNative,
    fileURLToPathNative,
    formatLegacyNative as jsFormatLegacyNative,
    parseLegacyNative as jsParseLegacyNative,
} from "./url/host.js";
import {
    domainToASCII as nodeDomainToASCII,
    domainToUnicode as nodeDomainToUnicode,
    pathToFileURL as nodePathToFileURL,
    resolve as nodeResolve,
} from "url";
import { HttpUrlOptions, LegacyUrl } from "./url/parts";
import type { LegacyParseRecord, QueryRecord } from "./url/params";

export { HttpUrlOptions, LegacyUrl } from "./url/parts";

function parseLegacyNative(input: string, parseQueryString: boolean): LegacyParseRecord {
    return readLegacyParseRecord(jsParseLegacyNative(input, parseQueryString));
}
function formatLegacyNative(url: LegacyParseRecord): string {
    return jsFormatLegacyNative(sendLegacyParseRecord(url), sendQueryRecordList(url.query));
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
            query.push({ name: entry.name, value: entry.value });
        }
    }
    return formatLegacyNative({
        protocol: url.protocol,
        slashes: url.slashes,
        auth: url.auth,
        host: url.host,
        port: url.port,
        hostname: url.hostname,
        hash: url.hash,
        search: url.search,
        query: move(query),
        pathname: url.pathname,
        path: url.path,
        href: url.href,
    });
}

export function parse(input: string): LegacyUrl {
    return parse(input, false);
}

export function parse(input: string, parseQueryString: boolean): LegacyUrl {
    const parsed = parseLegacyNative(input, parseQueryString);
    let query: URLSearchParams | null = null;
    if (parseQueryString) {
        let pairs: URLSearchParamsEntry[] = [];
        for (const row of parsed.query) {
            pairs.push(new URLSearchParamsEntry(row.name, row.value));
        }
        query = new URLSearchParams(pairs);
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
        parsed.href,
    );
}

export function pathToFileURL(path: string): URL {
    const native = nodePathToFileURL(path);
    return new URL(native.href());
}

export function resolve(from: string, to: string): string {
    return nodeResolve(from, to);
}

export function urlToHttpOptions(url: URL): HttpUrlOptions {
    const username = url.username();
    const password = url.password();
    let auth: string | null = null;
    if (!username.isEmpty() || !password.isEmpty()) {
        auth = decodeAuthComponentNative(username) + ":" + decodeAuthComponentNative(password);
    }
    return new HttpUrlOptions(
        url.protocol(),
        stripHostnameBrackets(url.hostname()),
        url.port(),
        url.pathname() + url.search(),
        auth,
    );
}

function stripHostnameBrackets(hostname: string): string {
    const from = hostname.after(hostname.start(), "[");
    if (from === null) {
        return hostname;
    }
    return hostname.slice(from, hostname.previous(hostname.end()) ?? hostname.end());
}

function readQueryRecord(item: ReceivedQuery_Object): QueryRecord {
    return {
        name: item.name(),
        value: item.value(),
    };
}

function readQueryRecordList(items: ReceivedQuery_Object[]): QueryRecord[] {
    let result: QueryRecord[] = [];
    result.reserve(items.len());
    for (const item of items) {
        result.push(readQueryRecord(item));
    }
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
        href: item.href(),
    };
}

function sendQueryRecord(item: QueryRecord): HostQueryRecord {
    return new HostQueryRecord(item.name, item.value);
}

function sendQueryRecordList(items: QueryRecord[]): HostQueryRecord[] {
    let result: HostQueryRecord[] = [];
    result.reserve(items.len());
    for (const item of items) {
        result.push(sendQueryRecord(item));
    }
    return move(result);
}

function sendLegacyParseRecord(item: LegacyParseRecord): HostFormatFields {
    return new HostFormatFields(
        item.protocol,
        item.slashes,
        item.auth,
        item.host,
        item.port,
        item.hostname,
        item.hash,
        item.search,
        item.pathname,
        item.path,
        item.href,
    );
}
