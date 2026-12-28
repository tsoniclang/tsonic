import { Headers, HeaderSnapshot } from "../http/headers";
import { snapshotHeaders } from "./headers";
import { SessionPlatform } from "./handles";

function pseudo(name: string, request: boolean, trailers: boolean): boolean {
    if (trailers) return false;
    if (name === ":status") return true;
    return request && (name === ":method" || name === ":authority" ||
        name === ":scheme" || name === ":path" || name === ":protocol");
}

function regular(name: string, value: string): void {
    if (name === "connection" || name === "keep-alive" || name === "proxy-connection" ||
        name === "transfer-encoding" || name === "upgrade" || (name === "te" && value !== "trailers")) {
        throw new Error("ERR_HTTP2_INVALID_CONNECTION_HEADERS: Invalid connection header " + name);
    }
}

export class Block {
    readonly fields: string[];
    readonly method: string;
    readonly status: string;

    constructor(names: string[], values: string[][], request: SessionPlatform | null, trailers: boolean) {
        let fields: string[] = [];
        let method = "GET";
        let status = "200";
        let found = false;
        let scheme = false;
        let path = false;
        let authority = false;
        let code = false;
        for (let i: uint32 = 0; i < names.count; i += 1) {
            const name = names[i];
            if (!name.startsWith(":")) continue;
            if (!pseudo(name, request !== null, trailers)) {
                throw new Error("ERR_HTTP2_INVALID_PSEUDOHEADER: Invalid pseudo-header " + name);
            }
            if (values[i].count !== 1) {
                throw new Error("ERR_HTTP2_HEADER_SINGLE_VALUE: Expected one value for " + name);
            }
            if (name === ":method") { found = true; method = copy(values[i][0]); }
            if (name === ":status") { code = true; status = copy(values[i][0]); }
            if (name === ":scheme") scheme = true;
            if (name === ":path") path = true;
            if (name === ":authority") authority = true;
            fields.add(copy(name));
            fields.add(copy(values[i][0]));
        }
        if (request !== null) {
            if (!found) { fields.add(":method"); fields.add(copy(method)); }
            if (!authority) { fields.add(":authority"); fields.add(copy(request.value.authority)); }
            if (method !== "CONNECT") {
                if (!scheme) { fields.add(":scheme"); fields.add(request.value.secure ? "https" : "http"); }
                if (!path) { fields.add(":path"); fields.add("/"); }
            }
        } else if (!trailers && !code) {
            fields.add(":status");
            fields.add(copy(status));
        }
        for (let i: uint32 = 0; i < names.count; i += 1) {
            if (names[i].startsWith(":")) continue;
            for (const value of values[i]) {
                regular(names[i], value);
                fields.add(copy(names[i]));
                fields.add(copy(value));
            }
        }
        this.fields = move(fields);
        this.status = move(status);
        this.method = move(method);
    }
}

export function received(fields: string[]): HeaderSnapshot {
    let headers = new Headers();
    for (let i: uint32 = 0; i < fields.count; i += 2) {
        headers.append(fields[i], fields[i + 1]);
    }
    return snapshotHeaders(headers);
}
