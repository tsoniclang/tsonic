import { Map } from "common:collections";
import {
    after,
    code as textCode,
    next,
    Position,
    contains,
    end as textEnd,
    find,
    fromBytes,
    isEmpty,
    join,
    slice,
    split,
    start,
    toBytes,
} from "common:text";
import { URLSearchParamsEntry } from "js:url";

import { ParseOptions, StringifyOptions } from "./querystring/options";

export { ParseOptions, StringifyOptions } from "./querystring/options";

export class QueryString {
    private readonly items: URLSearchParamsEntry[];
    private readonly grouped: Map<string, string[]>;

    constructor(entries: Slice<URLSearchParamsEntry>) {
        let items: URLSearchParamsEntry[] = [];
        let grouped = new Map<string, string[]>();
        for (const entry of entries) {
            const name = entry.name;
            const value = entry.value;
            items.push(new URLSearchParamsEntry(name, value));
            if (grouped.containsKey(name)) {
                grouped[name].push(value);
            } else {
                let values: string[] = [];
                values.push(value);
                grouped.set(name, move(values));
            }
        }
        this.items = move(items);
        this.grouped = move(grouped);
    }

    get(name: string): string | null {
        const values = this.grouped.get(name);
        if (values === null) {
            return null;
        }
        return values[0];
    }

    getAll(name: string): string[] {
        let result: string[] = [];
        const values = this.grouped.get(name);
        if (values !== null) {
            for (const value of values) {
                result.push(value);
            }
        }
        return move(result);
    }

    has(name: string): boolean {
        return this.grouped.containsKey(name);
    }

    names(): string[] {
        let result: string[] = [];
        for (const entry of this.grouped) {
            result.push(entry.key);
        }
        return move(result);
    }

    entries(): URLSearchParamsEntry[] {
        let result: URLSearchParamsEntry[] = [];
        for (const entry of this.items) {
            result.push(entry.clone());
        }
        return move(result);
    }

    size(): uint32 {
        return this.grouped.len();
    }

    toString(): string {
        return stringify(this);
    }
}

export function escape(text: string): string {
    let result: uint8[] = [];
    for (const byte of text.toBytes()) {
        if (isUnescapedByte(byte)) {
            result.push(byte);
        } else {
            result.push(37);
            result.push(hexDigit(byte >> 4));
            result.push(hexDigit(byte & 15));
        }
    }
    const escaped = fromBytes(result);
    if (escaped === null) {
        throw new Error("Escaped query text must contain only ASCII bytes");
    }
    return escaped;
}

export function parse(text: string): QueryString {
    return parse(text, new ParseOptions());
}

export function parse(text: string, options: ParseOptions): QueryString {
    const maxKeys = options.maxKeys ?? 1000;
    const decodePercent = options.decodeURIComponent ?? true;
    let count: uint32 = 0;
    let entries: URLSearchParamsEntry[] = [];
    const end = text.textEnd();
    let pos: Position = text.start();
    while (pos.compare(end) < 0) {
        if (maxKeys !== 0 && count >= maxKeys) {
            break;
        }
        count += 1;
        const separator = text.find("&", pos);
        const segment = text.slice(pos, separator ?? end);
        pos = separator === null ? end : nextChar(text, separator);
        if (segment.isEmpty()) {
            continue;
        }
        let keyText = segment;
        let valueText = "";
        const equals = segment.find("=");
        if (equals !== null) {
            keyText = segment.slice(segment.start(), equals);
            const valueStart = segment.after(equals, "=");
            valueText = segment.slice(valueStart ?? segment.textEnd(), segment.textEnd());
        }
        const name = decodeComponent(keyText, true, decodePercent);
        const value = decodeComponent(valueText, true, decodePercent);
        entries.push(new URLSearchParamsEntry(name, value));
    }
    return new QueryString(entries);
}

export function stringify(query: QueryString): string {
    return stringify(query, new StringifyOptions());
}

export function stringify(query: QueryString, options: StringifyOptions): string {
    const encode = options.encodeURIComponent ?? true;
    let parts: string[] = [];
    for (const key of query.names()) {
        const name = encode ? escape(key) : key;
        for (const raw of query.getAll(key)) {
            const value = encode ? escape(raw) : raw;
            parts.push(name + "=" + value);
        }
    }
    return parts.join("&");
}

export function unescape(text: string): string {
    return decodeComponent(text, false, true);
}

function decodeComponent(text: string, plusAsSpace: boolean, decodePercent: boolean): string {
    const hasPercent = decodePercent && text.contains("%");
    const hasPlus = plusAsSpace && text.contains("+");
    if (!hasPercent && !hasPlus) {
        return text;
    }
    if (!hasPercent) {
        return text.split("+").join(" ");
    }
    let parts: string[] = [];
    const end = text.textEnd();
    let literalStart: Position = text.start();
    let pos: Position = text.start();
    while (pos.compare(end) < 0) {
        const code = text.textCode(pos) ?? 0;
        if (code === 37) {
            const firstByte = percentByteAt(text, pos);
            if (firstByte >= 0) {
                if (literalStart.compare(pos) < 0) {
                    parts.push(text.slice(literalStart, pos));
                }
                const length = utf8Length(firstByte);
                let bytes: uint8[] = [uint8(firstByte)];
                pos = afterPercentTriplet(text, pos);
                // Stop before the first byte that cannot extend this prefix.
                // An incomplete valid prefix produces one replacement character.
                while (bytes.len() < length) {
                    const part = percentByteAt(text, pos);
                    if (part < 128 || part > 191) {
                        break;
                    }
                    if (bytes.len() === 1) {
                        if (firstByte === 224 && part < 160) {
                            break;
                        }
                        if (firstByte === 237 && part >= 160) {
                            break;
                        }
                        if (firstByte === 240 && part < 144) {
                            break;
                        }
                        if (firstByte === 244 && part >= 144) {
                            break;
                        }
                    }
                    bytes.push(uint8(part));
                    pos = afterPercentTriplet(text, pos);
                }
                parts.push(fromBytes(bytes) ?? "�");
                literalStart = pos;
                continue;
            }
        } else if (plusAsSpace && code === 43) {
            if (literalStart.compare(pos) < 0) {
                parts.push(text.slice(literalStart, pos));
            }
            parts.push(" ");
            pos = nextChar(text, pos);
            literalStart = pos;
            continue;
        }
        pos = nextChar(text, pos);
    }
    if (literalStart.compare(end) < 0) {
        parts.push(text.slice(literalStart, end));
    }
    return parts.join("");
}

function afterPercentTriplet(text: string, at: Position): Position {
    return nextChar(text, nextChar(text, nextChar(text, at)));
}

function hexDigit(value: uint8): uint8 {
    return value < 10 ? 48 + value : 55 + value;
}

function hexValue(code: uint32): int32 {
    if (code >= 48 && code <= 57) {
        return int32(code - 48);
    }
    if (code >= 65 && code <= 70) {
        return int32(code - 55);
    }
    if (code >= 97 && code <= 102) {
        return int32(code - 87);
    }
    return -1;
}

function isUnescapedByte(byte: uint8): boolean {
    return (
        (byte >= 48 && byte <= 57) ||
        (byte >= 65 && byte <= 90) ||
        (byte >= 97 && byte <= 122) ||
        byte === 45 ||
        byte === 95 ||
        byte === 46 ||
        byte === 33 ||
        byte === 126 ||
        byte === 42 ||
        byte === 39 ||
        byte === 40 ||
        byte === 41
    );
}

function nextChar(text: string, at: Position): Position {
    return text.next(at) ?? text.textEnd();
}

function percentByteAt(text: string, at: Position): int32 {
    const first = text.after(at, "%");
    if (first === null) {
        return -1;
    }
    const second = text.next(first);
    if (second === null) {
        return -1;
    }
    const high = hexValue(text.textCode(first) ?? 0);
    if (high < 0) {
        return -1;
    }
    const low = hexValue(text.textCode(second) ?? 0);
    if (low < 0) {
        return -1;
    }
    return high * 16 + low;
}

function utf8Length(byte: int32): uint32 {
    if (byte < 128) {
        return 1;
    }
    if (byte >= 194 && byte <= 223) {
        return 2;
    }
    if (byte >= 224 && byte <= 239) {
        return 3;
    }
    if (byte >= 240 && byte <= 244) {
        return 4;
    }
    return 0;
}
