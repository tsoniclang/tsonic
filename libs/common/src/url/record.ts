import { startsWith } from "../text";
// Owns the parts of a parsed URL and their text.

import { textOfBytes } from "./percent";

export class UrlRecord {
    scheme: string;
    username: string;
    password: string;
    host: string | null;
    port: int32 | null;
    segments: uint8[];
    // The path of a URL such as mailto:, which has no segments.
    opaque: string | null;
    query: string | null;
    fragment: string | null;

    constructor(scheme: owned<string>) {
        this.scheme = move(scheme);
        this.username = "";
        this.password = "";
        this.host = null;
        this.port = null;
        this.segments = [];
        this.opaque = null;
        this.query = null;
        this.fragment = null;
    }
}

export function isSpecial(scheme: string): boolean {
    return (
        scheme === "http" ||
        scheme === "https" ||
        scheme === "ws" ||
        scheme === "wss" ||
        scheme === "ftp" ||
        scheme === "file"
    );
}

export function defaultPort(scheme: string): int32 | null {
    if (scheme === "http" || scheme === "ws") {
        return 80;
    }
    if (scheme === "https" || scheme === "wss") {
        return 443;
    }
    if (scheme === "ftp") {
        return 21;
    }
    return null;
}

export function includesCredentials(url: UrlRecord): boolean {
    return url.username !== "" || url.password !== "";
}

export function pathText(url: UrlRecord): string {
    const opaque = url.opaque;
    if (opaque !== null) {
        return opaque;
    }
    return url.segments.len() === 0 ? "" : textOfBytes(url.segments);
}

export function hostText(url: UrlRecord): string {
    const host = url.host;
    if (host === null) {
        return "";
    }
    const port = url.port;
    return port === null ? host : `${host}:${port}`;
}

// The text of the URL with this query, which is not the one of the record if searchParams changed it.
export function serialize(url: UrlRecord, query: string | null): string {
    return serializePath(url, query, pathText(url));
}

export function serializePath(url: UrlRecord, query: string | null, path: string): string {
    let out = url.scheme + ":";
    const host = url.host;
    if (host !== null) {
        out += "//";
        if (includesCredentials(url)) {
            out += url.username;
            if (url.password !== "") {
                out += ":" + url.password;
            }
            out += "@";
        }
        out += hostText(url);
    } else if (url.opaque === null && path.startsWith("//")) {
        out += "/.";
    }
    out += path;
    if (query !== null) {
        out += "?" + query;
    }
    const fragment = url.fragment;
    if (fragment !== null) {
        out += "#" + fragment;
    }
    return out;
}

export function originText(url: UrlRecord): string {
    if (!isSpecial(url.scheme) || url.scheme === "file") {
        return "null";
    }
    return url.scheme + "://" + hostText(url);
}
