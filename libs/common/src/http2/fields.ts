import { byteCount, endsWith, isEmpty, parseUint32, startsWith, toLowercase } from "../text";
import { parseUint64 } from "../numbers/integer";
function token(name: string): boolean {
    if (name.isEmpty()) {
        return false;
    }
    for (const c of name) {
        if ((c.code >= 97 && c.code <= 122) || (c.code >= 48 && c.code <= 57)) {
            continue;
        }
        if (
            c.code === 33 ||
            c.code === 35 ||
            c.code === 36 ||
            c.code === 37 ||
            c.code === 38 ||
            c.code === 39 ||
            c.code === 42 ||
            c.code === 43 ||
            c.code === 45 ||
            c.code === 46 ||
            c.code === 94 ||
            c.code === 95 ||
            c.code === 96 ||
            c.code === 124 ||
            c.code === 126
        ) {
            continue;
        }
        return false;
    }
    return true;
}

function validValue(value: string): boolean {
    if (value.startsWith(" ") || value.endsWith(" ") || value.startsWith("\t") || value.endsWith("\t")) {
        return false;
    }
    for (const c of value) {
        if (c.code === 0 || c.code === 10 || c.code === 13) {
            return false;
        }
    }
    return true;
}

export class Head {
    readonly informational: boolean;
    readonly length: uint64 | null;
    readonly method: string;
    readonly status: uint32;

    constructor(status: uint32, method: string, length: uint64 | null) {
        this.informational = status > 0 && status < 200;
        this.length = length;
        this.method = method;
        this.status = status;
    }
}

export function inspect(fields: Slice<string>, request: boolean, trailers: boolean, end: boolean): Head | null {
    if (fields.len() % 2 !== 0 || (trailers && !end)) {
        return null;
    }
    let regular = false;
    let status: uint32 = 0;
    let method = "";
    let scheme = "";
    let path = "";
    let authority: string | null = null;
    let host: string | null = null;
    let length: uint64 | null = null;
    for (let i: uint32 = 0; i < fields.len(); i += 2) {
        const name = fields[i];
        const value = fields[i + 1];
        if (!validValue(value)) {
            return null;
        }
        if (name.startsWith(":")) {
            if (regular || trailers) {
                return null;
            }
            if (!request) {
                if (name !== ":status" || status !== 0 || value.byteCount() !== 3) {
                    return null;
                }
                status = parseUint32(value) ?? 0;
                if (status < 100 || status > 599 || status === 101 || (status < 200 && end)) {
                    return null;
                }
            } else if (name === ":method" && method.isEmpty() && !value.isEmpty()) {
                method = value;
            } else if (name === ":scheme" && scheme.isEmpty() && !value.isEmpty()) {
                scheme = value;
            } else if (name === ":path" && path.isEmpty() && !value.isEmpty()) {
                path = value;
            } else if (name === ":authority" && authority === null) {
                authority = value;
            } else {
                return null;
            }
            continue;
        }
        regular = true;
        if (
            !token(name) ||
            name === "connection" ||
            name === "keep-alive" ||
            name === "proxy-connection" ||
            name === "transfer-encoding" ||
            name === "upgrade" ||
            (name === "te" && (!request || value.toLowercase() !== "trailers"))
        ) {
            return null;
        }
        if (name === "host") {
            if (host !== null) {
                return null;
            }
            host = value;
        }
        if (name === "content-length") {
            if (trailers || value.isEmpty()) {
                return null;
            }
            for (const c of value) {
                if (c.code < 48 || c.code > 57) {
                    return null;
                }
            }
            const count = parseUint64(value);
            if (count === null || (length !== null && length !== count)) {
                return null;
            }
            length = count;
        }
    }
    if (!trailers) {
        if (request) {
            if (method.isEmpty()) {
                return null;
            }
            if (host !== null && authority !== null && host.toLowercase() !== authority.toLowercase()) {
                return null;
            }
            if (method === "CONNECT") {
                if (authority === null || authority.isEmpty() || !path.isEmpty() || !scheme.isEmpty()) {
                    return null;
                }
            } else if (scheme.isEmpty() || path.isEmpty()) {
                return null;
            }
        } else if (status === 0) {
            return null;
        }
    }
    return new Head(status, method, length);
}
