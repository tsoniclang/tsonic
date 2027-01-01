import {
    next,
    end,
    find,
    findLast,
    fromBytes,
    slice,
    split,
    start,
    startsWith,
    toBytes,
    toLowercase,
    trim,
} from "common:text";
import { AsyncSequence } from "lang:sequences";
import { URL } from "../url";
import { percentBytes } from "../url/percent";
import { decodeText } from "../text/base64";
import { ReadableStream } from "../streams";
import type { AbortSignal } from "../abort";
import { BodyHold } from "./body";
import { Headers, validateToken } from "./headers";
import { NativeResponse, Response } from "./response";

function media(text: string): string {
    const fallback = "text/plain;charset=US-ASCII";
    if (text === "") {
        return fallback;
    }
    const type = text.startsWith(";") ? "text/plain" + text : text;
    const delimiter = type.find(";") ?? type.end();
    const name = type.slice(type.start(), delimiter).trim().toLowercase();
    const pieces = name.split("/");
    if (pieces.len() !== 2) {
        return fallback;
    }
    try {
        validateToken(pieces[0]);
        validateToken(pieces[1]);
    } catch {
        return fallback;
    }
    return name + type.slice(delimiter);
}

async function* once(data: owned<uint8[]>, signal: owned<AbortSignal>): AsyncSequence<uint8[]> {
    signal.throwIfAborted();
    yield move(data);
}

export function dataResponse(url: URL, signal: AbortSignal): Response {
    const source = url.pathname() + url.search();
    const comma = source.find(",");
    if (comma === null) {
        throw new Error("fetch failed");
    }
    let type = source.slice(source.start(), comma).trim();
    const payload = source.slice(source.next(comma) ?? source.end());
    let bytes = percentBytes(payload.toBytes());
    const last = type.findLast(";");
    if (
        last !== null &&
        type
            .slice(type.next(last) ?? type.end())
            .trim()
            .toLowercase() === "base64"
    ) {
        type = type.slice(type.start(), last).trim();
        const encoded = fromBytes(bytes);
        if (encoded === null) {
            throw new Error("fetch failed");
        }
        const decoded = decodeText(encoded, false);
        if (decoded === null) {
            throw new Error("fetch failed");
        }
        bytes = move(decoded);
    }
    let headers = new Headers();
    headers.set("content-type", media(type));
    const head = new NativeResponse(200, "OK", move(headers), {
        type: "basic",
        url: url.href(),
        redirected: false,
    });
    const stream = ReadableStream.from(once(move(bytes), signal.clone()));
    return new Response(head, new BodyHold(move(stream), ""));
}
