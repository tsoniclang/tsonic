import { next, end, find, isEmpty, replaceAll, slice, split, start, toLowercase, trim } from "common:text";
import { AsyncSequence } from "lang:sequences";
import { Compression, type Format, Gzip, Deflate, Raw, Brotli } from "common:compression";
import { integrityDigest } from "common:network/integrity";
import { encodeBytes } from "common:text/base64";
import { NativeResponse, Response } from "./response";
import { BodyHold } from "./body";

async function* decoded(input: owned<AsyncSequence<uint8[]>>, format: owned<Format>): AsyncSequence<uint8[]> {
    let decoder: Compression | null = null;
    for await (const data of move(input)) {
        if (data.len() === 0) {
            continue;
        }
        if (decoder === null) {
            if (is<Deflate>(format) && (data[0] & 15) !== 8) {
                decoder = new Compression(new Raw(), true, false);
            } else {
                decoder = new Compression(format, true, is<Gzip>(format));
            }
        }
        decoder.put(move(data), false);
        while (true) {
            const chunk = decoder.next();
            if (chunk === null) {
                break;
            }
            yield move(chunk);
        }
    }
    if (decoder === null) {
        return;
    }
    decoder.put([], true);
    while (true) {
        const chunk = decoder.next();
        if (chunk === null) {
            return;
        }
        yield move(chunk);
    }
}

export function decode(input: owned<AsyncSequence<uint8[]>>, header: string | null): AsyncSequence<uint8[]> {
    if (header === null || header === "") {
        return move(input);
    }
    const labels = header.toLowercase().split(",");
    let formats: Format[] = [];
    for (const label of labels) {
        const format = label.trim();
        if (format === "gzip" || format === "x-gzip") {
            formats.push(new Gzip());
        } else if (format === "deflate" || format === "x-deflate") {
            formats.push(new Deflate());
        } else if (format === "br") {
            formats.push(new Brotli());
        } else if (format !== "identity") {
            return move(input);
        }
    }
    let result = move(input);
    while (formats.len() > 0) {
        result = decoded(move(result), formats.remove(formats.len() - 1));
    }
    return move(result);
}

function strength(name: string): int32 {
    if (name === "sha512") {
        return 512;
    }
    if (name === "sha384") {
        return 384;
    }
    if (name === "sha256") {
        return 256;
    }
    return 0;
}

function unpad(value: string): string {
    const first = value.find("=");
    if (first === null) {
        return value;
    }
    const suffix = value.slice(first);
    if (suffix !== "=" && suffix !== "==") {
        return value;
    }
    return value.slice(value.start(), first);
}

export async function verified(input: owned<Response>, integrity: owned<string>): Task<Response> {
    if (integrity.isEmpty()) {
        return move(input);
    }
    let size = 0;
    let allowed: string[] = [];
    for (const item of integrity.replaceAll("\t", " ").replaceAll("\n", " ").replaceAll("\r", " ").split(" ")) {
        const dash = item.find("-");
        if (dash === null) {
            continue;
        }
        const bits = strength(item.slice(item.start(), dash));
        if (bits === 0 || bits < size) {
            continue;
        }
        if (bits > size) {
            size = bits;
            allowed = [];
        }
        const value = item.slice(item.next(dash) ?? item.end());
        const hash = value.slice(value.start(), value.find("?") ?? value.end());
        allowed.push(unpad(hash.replaceAll("-", "+").replaceAll("_", "/")));
    }
    if (size === 0) {
        return move(input);
    }
    let response = move(input);
    const bytes = await response.bytes();
    const digest = integrityDigest(bytes, size);
    const actual = unpad(encodeBytes(digest, false));
    for (const expected of allowed) {
        if (actual === expected) {
            return new Response(new NativeResponse(response), new BodyHold(bytes));
        }
    }
    throw new Error("fetch failed: integrity mismatch");
}
