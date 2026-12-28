import { URL } from "../url";
import { Endpoint } from "../url/endpoint";
import { crypto } from "../crypto";
import { encodeBytes } from "../text/base64";
import { Connection } from "../network/connection";
import { TlsOptions } from "../network/tls";
import { token, trimOWS } from "../network/headers";
import { Header, Request, request } from "../network/http";

function invalid(): Error {
    return new Error("ERR_INVALID_ARG_VALUE: Invalid WebSocket URL or protocol");
}

export class Destination {
    readonly href: string;
    readonly host: string;
    readonly endpoint: Endpoint;
    readonly protocols: string[];

    constructor(text: string, protocols: Slice<string>) {
        if (!URL.canParse(text)) throw invalid();
        let url = new URL(text);
        const scheme = url.protocol();
        if (scheme === "http:") url.setProtocol("ws:");
        else if (scheme === "https:") url.setProtocol("wss:");
        else if (scheme !== "ws:" && scheme !== "wss:") throw invalid();
        if (url.href().contains("#")) throw invalid();
        if (url.username() !== "" || url.password() !== "") throw invalid();
        let seen: string[] = [];
        for (const protocol of protocols) {
            if (protocol.isEmpty) throw invalid();
            for (const code of protocol) if (!token(code)) throw invalid();
            for (const existing of seen) if (protocol === existing) throw invalid();
            seen.add(protocol);
        }
        this.href = url.href();
        this.host = url.host();
        this.endpoint = new Endpoint(url);
        this.protocols = move(seen);
    }
}

function offer(site: Destination, key: string): Request {
    let headers: Header[] = [
        new Header("Host", site.host),
        new Header("Connection", "Upgrade"),
        new Header("Upgrade", "websocket"),
        new Header("Sec-WebSocket-Key", key),
        new Header("Sec-WebSocket-Version", "13")
    ];
    if (site.protocols.count > 0) headers.add(new Header("Sec-WebSocket-Protocol", site.protocols.join(", ")));
    return new Request("GET", site.endpoint.target, move(headers), null);
}

function rejected(): Error { return new Error("WebSocket handshake failed"); }

function check(headers: Header[], expected: string, offered: string[]): string {
    let upgrade = false;
    let connection = false;
    let accepted = false;
    let protocol = "";
    for (const header of headers) {
        const name = header.name.lower();
        const value = header.value;
        if (name === "connection") {
            for (const item of value.split(",")) if (trimOWS(item).lower() === "upgrade") connection = true;
        } else if (name === "upgrade") {
            if (upgrade || value.lower() !== "websocket") throw rejected();
            upgrade = true;
        } else if (name === "sec-websocket-accept") {
            if (accepted || value !== expected) throw rejected();
            accepted = true;
        } else if (name === "sec-websocket-extensions") throw rejected();
        else if (name === "sec-websocket-protocol") {
            if (protocol !== "") throw rejected();
            for (const item of offered) if (value === item) protocol = item;
            if (protocol === "") throw rejected();
        }
    }
    if (!upgrade || !connection || !accepted || (protocol === "" && offered.count !== 0)) throw rejected();
    return protocol;
}

export class Opening {
    readonly protocol: string;
    readonly first: uint8[];
    constructor(protocol: string, first: owned<uint8[]>) {
        this.protocol = protocol;
        this.first = move(first);
    }
}

export async function handshake(connection: owned<Connection>, target: owned<Shared<Destination>>): Task<Opening> {
    let nonce: uint8[] = [];
    nonce.resize(16, 0);
    crypto.getRandomValues(nonce);
    const key = encodeBytes(nonce, false);
    const challenge = key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    const digest = await crypto.subtle().digest("SHA-1", challenge.toBytes());
    const host = target.value.endpoint.hostname;
    const tls = target.value.endpoint.secure ? new TlsOptions(host) : null;
    await connection.connect(host, target.value.endpoint.port, tls);
    const response = await request(connection, offer(target.value, key));
    if (response.status !== 101) throw rejected();
    const protocol = check(response.headers, encodeBytes(digest, false), target.value.protocols);
    const { connection: active, bytes } = response.body.upgrade();
    return new Opening(protocol, move(bytes));
}
