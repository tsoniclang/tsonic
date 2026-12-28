import { ImplicitlyCopyable } from "lang:capabilities";

// Owns application/x-www-form-urlencoded, the form of a query with names and values.
import { addEncoded, decodeText, formSet, textOfBytes } from "./percent";

export class URLSearchParamsEntry implements ImplicitlyCopyable {
    readonly name: string;
    readonly value: string;

    constructor(name: string, value: string) {
        this.name = name;
        this.value = value;
    }
}

function decoded(bytes: Slice<uint8>): string {
    let plain: uint8[] = [];
    for (const b of bytes) plain.add(b === 0x2B ? 0x20 : b);
    return decodeText(plain);
}

function addPair(out: mut<URLSearchParamsEntry[]>, pair: Slice<uint8>): void {
    if (pair.count === 0) return;
    let equals: uint32 = 0;
    while (equals < pair.count && pair[equals] !== 0x3D) equals += 1;
    const name = decoded(pair.slice(0, equals));
    const value = equals < pair.count ? decoded(pair.slice(equals + 1)) : "";
    out.add(new URLSearchParamsEntry(name, value));
}

export function parseForm(query: string): URLSearchParamsEntry[] {
    const bytes = query.toBytes();
    let out: URLSearchParamsEntry[] = [];
    let start: uint32 = 0;
    for (let i: uint32 = 0; i < bytes.count; i += 1) {
        if (bytes[i] !== 0x26) continue;
        addPair(out, bytes.slice(start, i));
        start = i + 1;
    }
    addPair(out, bytes.slice(start));
    return move(out);
}

function addFormText(out: mut<uint8[]>, text: string): void {
    for (const c of text) {
        if (c.code === 0x20) out.add(0x2B);
        else addEncoded(out, c.code, formSet);
    }
}

export function writeForm(entries: Slice<URLSearchParamsEntry>): string {
    let out: uint8[] = [];
    for (const entry of entries) {
        if (out.count > 0) out.add(0x26);
        addFormText(out, entry.name);
        out.add(0x3D);
        addFormText(out, entry.value);
    }
    return textOfBytes(out);
}
