import { byteCount, toBytes } from "common:text";
import {
    nativeSubmit,
    nativeFeed,
    nativeNext,
    nativeOutput,
    nativeSettings,
    nativeHeaders,
    nativeConsume,
    nativeData,
    nativeGoaway,
    nativePing,
    nativeReset,
    eventBytes,
    eventFields,
    eventStream,
    eventCode,
    eventKind,
    NativeSession,
    NativeEvent,
} from "./http2/engine";
import { Compression } from "./http2/hpack";

function check(value: boolean, what: string): void {
    if (!value) {
        throw new Error(what);
    }
}

function next(session: NativeSession, kind: uint32, id: uint32): NativeEvent {
    const event = nativeNext(session);
    if (event === null || eventKind(event) !== kind || eventStream(event) !== id) {
        throw new Error("event order");
    }
    return move(event);
}

function send(a: NativeSession, b: NativeSession): void {
    const bytes = nativeOutput(a);
    for (let i: uint32 = 0; i < bytes.len(); i += 1) {
        nativeFeed(b, bytes.slice(i, i + 1));
    }
}

function hpack(): void {
    let table = new Compression();
    const first: uint8[] = [
        0x82, 0x86, 0x84, 0x41, 0x8c, 0xf1, 0xe3, 0xc2, 0xe5, 0xf2, 0x3a, 0x6b, 0xa0, 0xab, 0x90, 0xf4, 0xff,
    ];
    const fields = table.decode(move(first), 1000);
    check(fields !== null && fields[7] === "www.example.com", "RFC 7541 C.4.1");
    const reused = table.decode([0xbe], 80);
    check(reused !== null && reused[1] === "www.example.com", "indexed");
    let rejected = false;
    try {
        table.decode([1, 0x81, 0xff], 200);
    } catch {
        rejected = true;
    }
    check(rejected, "Huffman padding");
}

function session(): void {
    const client = new NativeSession(false, 100, 40000);
    const server = new NativeSession(true, 100, 40000);
    const settings: uint32[] = [3, 1, 4, 2];
    const empty: uint32[] = [];
    nativeSubmit(server, settings);
    nativeSubmit(client, empty);
    send(client, server);
    send(server, client);
    send(client, server);
    next(client, 4, 0);
    next(server, 4, 0);
    check(nativeSettings(client, true)[2] === 1 && nativeSettings(server, false)[3] === 2, "ACK");
    const ping = "12345678".toBytes();
    nativePing(client, ping);
    send(client, server);
    send(server, client);
    const pong = next(client, 5, 0);
    check(eventBytes(pong).len() === 8 && eventBytes(pong).len() === 0, "ping");
    let value = "a";
    while (value.byteCount() < 16384) {
        value += value;
    }
    const request: string[] = [":method", "POST", ":scheme", "http", ":path", "/", "x", value];
    const first = nativeHeaders(client, -1, request, false, true);
    const second = nativeHeaders(client, -1, request, true, false);
    send(client, server);
    next(client, 7, first);
    const headers = next(server, 1, first);
    check(eventFields(headers)[7] === value && eventFields(headers).len() === 0, "continuation");
    check(nativeNext(server) === null, "peer limit");
    nativeData(client, first, [1, 2, 3], true);
    send(client, server);
    check(eventBytes(next(server, 0, first)).len() === 2 && nativeNext(client) === null, "window");
    nativeConsume(server, first, 2);
    send(server, client);
    send(client, server);
    next(client, 10, first);
    check(eventBytes(next(server, 0, first))[0] === 3, "unblocked");
    next(server, 2, first);
    const reply: string[] = [":status", "200"];
    nativeHeaders(server, int32(first), reply, true, false);
    send(server, client);
    next(server, 7, first);
    next(server, 3, first);
    next(client, 1, first);
    next(client, 2, first);
    next(client, 3, first);
    send(client, server);
    next(server, 1, second);
    next(server, 2, second);
    nativeReset(server, second, 8);
    nativeGoaway(server);
    send(server, client);
    next(client, 7, second);
    check(eventCode(next(client, 3, second)) === 8, "reset");
    next(client, 6, second);
}

export function main(): void {
    hpack();
    session();
    const peer = new NativeSession(false, 100, 4096);
    const empty: uint32[] = [];
    nativeSubmit(peer, empty);
    const bad: uint8[] = [0, 0, 0, 4, 1, 0, 0, 0, 0];
    nativeFeed(peer, bad);
    nativeOutput(peer);
    check(eventCode(next(peer, 8, 0)) === 1, "initial settings");
}
