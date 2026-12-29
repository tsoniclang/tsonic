import { startsWith } from "common:text";
import { Headers, HeaderSnapshot } from "../http/headers";
import { snapshotHeaders } from "./headers";
import { SessionPlatform } from "./handles";

function pseudo(name: string, request: boolean, trailers: boolean): boolean {
    if (trailers) {
        return false;
    }
    if (name === ":status") {
        return true;
    }
    return (
        request &&
        (name === ":method" || name === ":authority" || name === ":scheme" || name === ":path" || name === ":protocol")
    );
}

function regular(name: string, value: string): void {
    if (
        name === "connection" ||
        name === "keep-alive" ||
        name === "proxy-connection" ||
        name === "transfer-encoding" ||
        name === "upgrade" ||
        (name === "te" && value !== "trailers")
    ) {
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
        for (let i: uint32 = 0; i < names.len(); i += 1) {
            const name = names[i];
            if (!name.startsWith(":")) {
                continue;
            }
            if (!pseudo(name, request !== null, trailers)) {
                throw new Error("ERR_HTTP2_INVALID_PSEUDOHEADER: Invalid pseudo-header " + name);
            }
            if (values[i].len() !== 1) {
                throw new Error("ERR_HTTP2_HEADER_SINGLE_VALUE: Expected one value for " + name);
            }
            if (name === ":method") {
                found = true;
                method = values[i][0].clone();
            }
            if (name === ":status") {
                code = true;
                status = values[i][0].clone();
            }
            if (name === ":scheme") {
                scheme = true;
            }
            if (name === ":path") {
                path = true;
            }
            if (name === ":authority") {
                authority = true;
            }
            fields.push(name.clone());
            fields.push(values[i][0].clone());
        }
        if (request !== null) {
            if (!found) {
                fields.push(":method");
                fields.push(method.clone());
            }
            if (!authority) {
                fields.push(":authority");
                fields.push(request.value.authority.clone());
            }
            if (method !== "CONNECT") {
                if (!scheme) {
                    fields.push(":scheme");
                    fields.push("http");
                }
                if (!path) {
                    fields.push(":path");
                    fields.push("/");
                }
            }
        } else if (!trailers && !code) {
            fields.push(":status");
            fields.push(status.clone());
        }
        for (let i: uint32 = 0; i < names.len(); i += 1) {
            if (names[i].startsWith(":")) {
                continue;
            }
            for (const value of values[i]) {
                regular(names[i], value);
                fields.push(names[i].clone());
                fields.push(value.clone());
            }
        }
        this.fields = move(fields);
        this.status = move(status);
        this.method = move(method);
    }
}

export function received(fields: string[]): HeaderSnapshot {
    let headers = new Headers();
    for (let i: uint32 = 0; i < fields.len(); i += 2) {
        headers.append(fields[i], fields[i + 1]);
    }
    return snapshotHeaders(headers);
}
