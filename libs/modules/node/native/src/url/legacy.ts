import { Set } from "common:collections";
import {
    code,
    next,
    previous,
    after as textAfter,
    Position,
    contains,
    end as textEnd,
    endsWith,
    find,
    findLast,
    fromBytes,
    isEmpty,
    join,
    slice,
    split,
    start as textStart,
    startsWith,
    toBytes,
    toLowercase,
} from "common:text";
// Node's legacy form keeps written ports, raw queries and relative paths.
import { LegacyUrl } from "./parts";
import { URLSearchParams } from "js:url";
import { domainToASCII } from "../url";
import { addEscape, escapedByte } from "common:text/hex";
import { textOfBytes } from "common:url/percent";

export function decodeComponent(text: string): string {
    if (!text.contains("%")) {
        return text;
    }
    const input = text.toBytes();
    let out: uint8[] = [];
    for (let i: uint32 = 0; i < input.len(); i += 1) {
        if (input[i] !== 0x25) {
            out.push(input[i]);
        } else {
            const value = escapedByte(input, i);
            if (value < 0) {
                throw new Error("URI malformed");
            }
            out.push(uint8(value));
            i += 2;
        }
    }
    const result = fromBytes(out);
    if (result === null) {
        throw new Error("URI malformed");
    }
    return result;
}

function component(text: string, auth: boolean): string {
    let result: uint8[] = [];
    for (const b of text.toBytes()) {
        if (
            (b >= 65 && b <= 90) ||
            (b >= 97 && b <= 122) ||
            (b >= 48 && b <= 57) ||
            b === 33 ||
            (b >= 39 && b <= 42) ||
            b === 45 ||
            b === 46 ||
            b === 95 ||
            b === 126 ||
            (auth && b === 58)
        ) {
            result.push(b);
        } else {
            addEscape(result, b);
        }
    }
    return textOfBytes(result);
}

function escape(text: string): string {
    let result: uint8[] = [];
    for (const b of text.toBytes()) {
        if (
            b === 9 ||
            b === 10 ||
            b === 13 ||
            b === 32 ||
            b === 34 ||
            b === 39 ||
            b === 60 ||
            b === 62 ||
            b === 92 ||
            b === 94 ||
            b === 96 ||
            (b >= 123 && b <= 125)
        ) {
            addEscape(result, b);
        } else {
            result.push(b);
        }
    }
    return textOfBytes(result);
}

function hierarchical(protocol: string): boolean {
    return (
        protocol === "http:" ||
        protocol === "https:" ||
        protocol === "ftp:" ||
        protocol === "gopher:" ||
        protocol === "file:" ||
        protocol === "ws:" ||
        protocol === "wss:"
    );
}

function prefix(protocol: string, slashes: boolean, auth: string, host: string): string {
    let result = protocol;
    if (slashes) {
        result += "//";
    }
    if (!auth.isEmpty()) {
        result += component(auth, true) + "@";
    }
    return result + host;
}

function protocolEnd(text: string): Position {
    let at = text.textStart();
    while (at.compare(text.textEnd()) !== 0) {
        const c = text.code(at) ?? 0;
        if (c === char(":").code && at.compare(text.textStart()) !== 0) {
            return text.next(at) ?? text.textEnd();
        }
        if (
            !(c >= 65 && c <= 90) &&
            !(c >= 97 && c <= 122) &&
            !(c >= 48 && c <= 57) &&
            c !== 43 &&
            c !== 45 &&
            c !== 46
        ) {
            break;
        }
        at = text.next(at) ?? text.textEnd();
    }
    return text.textStart();
}

function trim(text: string): string {
    let start = text.textStart();
    let end = text.textEnd();
    while (start.compare(end) < 0 && (text.code(start) ?? 0) <= 32) {
        start = text.next(start) ?? end;
    }
    while (start.compare(end) < 0) {
        const before = text.previous(end);
        if (before === null || (text.code(before) ?? 0) > 32) {
            break;
        }
        end = before;
    }
    return text.slice(start, end);
}

function digits(text: string): boolean {
    for (const c of text) {
        if (c.code < 48 || c.code > 57) {
            return false;
        }
    }
    return true;
}

function groupedQuery(search: string | null): URLSearchParams {
    const query = new URLSearchParams();
    const entries = new URLSearchParams(search);
    let used = new Set<string>();
    for (const name of entries.keys()) {
        if (used.contains(name)) {
            continue;
        }
        used.insert(name);
        for (const value of entries.getAll(name)) {
            query.append(name, value);
        }
    }
    return move(query);
}

export function parseLegacy(input: string, parseQueryString: boolean): LegacyUrl {
    const text = trim(input);
    const hashAt = text.find("#") ?? text.textEnd();
    const hash = hashAt.compare(text.textEnd()) === 0 ? null : escape(text.slice(hashAt));
    const beforeHash = text.slice(text.textStart(), hashAt);
    const queryAt = beforeHash.find("?") ?? beforeHash.textEnd();
    const search = queryAt.compare(beforeHash.textEnd()) === 0 ? null : escape(beforeHash.slice(queryAt));
    const body = beforeHash.slice(beforeHash.textStart(), queryAt).split("\\").join("/");
    const start = protocolEnd(body);
    const protocol = body.slice(body.textStart(), start).toLowercase();
    let path = body.slice(start);
    let slashes = false;
    let host: string | null = null;
    let hostname: string | null = null;
    let auth: string | null = null;
    let port: string | null = null;
    if (protocol !== "javascript:") {
        const after = path.textAfter(path.textStart(), "//");
        if (after !== null && (!protocol.isEmpty() || path.slice(after).split("/")[0].contains("@"))) {
            slashes = true;
            path = path.slice(after);
        }
        if (slashes || (!protocol.isEmpty() && !hierarchical(protocol))) {
            const cut = path.find("/") ?? path.textEnd();
            let name = path.slice(path.textStart(), cut);
            path = path.slice(cut);
            const separator = name.findLast("@");
            if (separator !== null) {
                auth = decodeComponent(name.slice(name.textStart(), separator));
                name = name.slice(name.next(separator) ?? name.textEnd());
            }
            const colon = name.findLast(":");
            if (colon !== null) {
                const suffix = name.slice(name.next(colon) ?? name.textEnd());
                if (digits(suffix)) {
                    if (!suffix.isEmpty()) {
                        port = suffix;
                    }
                    name = name.slice(name.textStart(), colon);
                }
            }
            const bracket = name.startsWith("[") && name.endsWith("]");
            let normalized = name.toLowercase();
            if (bracket) {
                hostname = normalized.slice(
                    normalized.next(normalized.textStart()) ?? normalized.textEnd(),
                    normalized.previous(normalized.textEnd()) ?? normalized.textEnd(),
                );
            } else {
                if (!name.isEmpty()) {
                    normalized = domainToASCII(name);
                    if (normalized.isEmpty()) {
                        throw new Error("ERR_INVALID_URL: Invalid URL");
                    }
                }
                hostname = normalized;
            }
            host = normalized + (port === null ? "" : ":" + port);
            if (path.isEmpty() && (bracket || (!normalized.isEmpty() && hierarchical(protocol)))) {
                path = "/";
            }
        }
        path = escape(path);
    }
    const joined = path + (search ?? "");
    const href = prefix(protocol, slashes, auth ?? "", host ?? "") + joined + (hash ?? "");
    const query = parseQueryString ? groupedQuery(search) : null;
    return new LegacyUrl(
        protocol.isEmpty() ? null : protocol,
        slashes ? true : null,
        auth,
        host,
        port,
        hostname,
        hash,
        search,
        query,
        path.isEmpty() ? null : path,
        joined.isEmpty() ? null : joined,
        href,
    );
}

export function formatLegacy(url: LegacyUrl): string {
    let protocol = url.protocol ?? "";
    if (!protocol.isEmpty() && !protocol.endsWith(":")) {
        protocol += ":";
    }
    let host = url.host ?? "";
    if (host.isEmpty() && url.hostname !== null) {
        host = url.hostname;
        if (host.contains(":") && !host.startsWith("[")) {
            host = "[" + host + "]";
        }
        const port = url.port ?? "";
        if (!port.isEmpty()) {
            host += ":" + port;
        }
    }
    const slashes =
        (url.slashes ?? false) ||
        (!host.isEmpty() && (protocol.isEmpty() || hierarchical(protocol))) ||
        protocol === "file:";
    let path = (url.pathname ?? "").split("?").join("%3F").split("#").join("%23");
    if (slashes && !path.isEmpty() && !path.startsWith("/")) {
        path = "/" + path;
    }
    let search = url.search ?? "";
    const query = url.query.clone();
    if (search.isEmpty() && query !== null) {
        let pairs: string[] = [];
        for (const entry of query.entries()) {
            pairs.push(component(entry.name, false) + "=" + component(entry.value, false));
        }
        search = pairs.join("&");
    }
    if (!search.isEmpty() && !search.startsWith("?")) {
        search = "?" + search;
    }
    let hash = url.hash ?? "";
    if (!hash.isEmpty() && !hash.startsWith("#")) {
        hash = "#" + hash;
    }
    return prefix(protocol, slashes, url.auth ?? "", host) + path + search.split("#").join("%23") + hash;
}

function reducePath(text: string): string {
    const absolute = text.startsWith("/");
    let result: string[] = [];
    for (const segment of text.split("/")) {
        if (segment === ".") {
            continue;
        }
        if (segment === "..") {
            if (result.len() > uint32(absolute ? 1 : 0) && result[result.len() - 1] !== "..") {
                result.remove(result.len() - 1);
                continue;
            }
            if (absolute) {
                continue;
            }
        }
        result.push(segment);
    }
    let path = result.join("/");
    if (absolute && path.isEmpty()) {
        return "/";
    }
    if ((text.endsWith("/.") || text.endsWith("/..")) && !path.endsWith("/")) {
        path += "/";
    }
    return path;
}

export function resolveLegacy(from: string, to: string): string {
    const base = parseLegacy(from, false);
    const protocol = base.protocol ?? "";
    if (to.startsWith("//")) {
        return parseLegacy(protocol + to, false).href ?? "";
    }
    const relative = parseLegacy(to, false);
    if (relative.protocol !== null) {
        return relative.href ?? "";
    }
    if (!protocol.isEmpty() && !hierarchical(protocol) && !to.startsWith("#") && !to.startsWith("?") && !to.isEmpty()) {
        return parseLegacy(protocol + to, false).href ?? "";
    }
    const head = prefix(protocol, base.slashes ?? false, base.auth ?? "", base.host ?? "");
    let path = base.pathname ?? "";
    const target = relative.pathname;
    if (target === null) {
        return head + path + (relative.search ?? base.search ?? "") + (relative.hash ?? "");
    }
    const last = path.findLast("/");
    if (target.startsWith("/") || last === null) {
        path = target;
    } else {
        path = path.slice(path.textStart(), path.next(last) ?? path.textEnd()) + target;
    }
    return head + reducePath(path) + (relative.search ?? "") + (relative.hash ?? "");
}
