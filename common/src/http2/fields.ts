import { parseUint64 } from "../numbers/integer";
function token(name: string): boolean {
    if (name.isEmpty) return false;
    for (const c of name) {
        if ((c >= 97 && c <= 122) || (c >= 48 && c <= 57)) continue;
        if (c === 33 || c === 35 || c === 36 || c === 37 || c === 38 || c === 39 || c === 42 ||
            c === 43 || c === 45 || c === 46 || c === 94 || c === 95 || c === 96 || c === 124 || c === 126) continue;
        return false;
    }
    return true;
}

function validValue(value: string): boolean {
    if (value.startsWith(" ") || value.endsWith(" ") || value.startsWith("\t") || value.endsWith("\t")) return false;
    for (const c of value) if (c === 0 || c === 10 || c === 13) return false;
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
    if (fields.count % 2 !== 0 || (trailers && !end)) return null;
    let regular = false;
    let status: uint32 = 0;
    let method = "";
    let scheme = "";
    let path = "";
    let authority: string | null = null;
    let host: string | null = null;
    let length: uint64 | null = null;
    for (let i: uint32 = 0; i < fields.count; i += 2) {
        const name = fields[i];
        const value = fields[i + 1];
        if (!validValue(value)) return null;
        if (name.startsWith(":")) {
            if (regular || trailers) return null;
            if (!request) {
                if (name !== ":status" || status !== 0 || value.byteCount !== 3) return null;
                status = uint32.parse(value) ?? 0;
                if (status < 100 || status > 599 || status === 101 || (status < 200 && end)) return null;
            } else if (name === ":method" && method.isEmpty && !value.isEmpty) method = value;
            else if (name === ":scheme" && scheme.isEmpty && !value.isEmpty) scheme = value;
            else if (name === ":path" && path.isEmpty && !value.isEmpty) path = value;
            else if (name === ":authority" && authority === null) authority = value;
            else return null;
            continue;
        }
        regular = true;
        if (!token(name) || name === "connection" || name === "keep-alive" || name === "proxy-connection" ||
            name === "transfer-encoding" || name === "upgrade" || (name === "te" && (!request || value.lower() !== "trailers"))) return null;
        if (name === "host") {
            if (host !== null) return null;
            host = value;
        }
        if (name === "content-length") {
            if (trailers || value.isEmpty) return null;
            for (const c of value) if (c < 48 || c > 57) return null;
            const count = parseUint64(value);
            if (count === null || (length !== null && length !== count)) return null;
            length = count;
        }
    }
    if (!trailers) {
        if (request) {
            if (method.isEmpty) return null;
            if (host !== null && authority !== null && host.lower() !== authority.lower()) return null;
            if (method === "CONNECT") {
                if (authority === null || authority.isEmpty || !path.isEmpty || !scheme.isEmpty) return null;
            } else if (scheme.isEmpty || path.isEmpty) return null;
        } else if (status === 0) return null;
    }
    return new Head(status, method, length);
}
