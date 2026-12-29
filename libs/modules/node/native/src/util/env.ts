import { Map } from "common:collections";
import { fromBytes, replaceAll, toBytes } from "common:text";
import { sortedOrder } from "../text/order";

export function parseEnv(content: string): Map<string, string> {
    const bytes = content.replaceAll("\r", "").toBytes();
    const len = bytes.len();
    let values = new Map<string, string>();
    let pos: uint32 = 0;
    while (pos < len) {
        pos = parseLine(bytes, pos, values);
    }
    const ordered = sortMap(values);
    return move(ordered);
}

function parseLine(bytes: uint8[], start: uint32, values: mut<Map<string, string>>): uint32 {
    const len = bytes.len();
    let pos = skipHorizontal(bytes, start);
    if (pos >= len) {
        return len;
    }
    if (bytes[pos] === 10) {
        return pos + 1;
    }
    if (bytes[pos] === 35) {
        return afterLine(bytes, pos);
    }
    if (hasExportPrefix(bytes, pos)) {
        pos += 7;
        pos = skipHorizontal(bytes, pos);
    }
    let eq = pos;
    while (eq < len && bytes[eq] !== 10 && bytes[eq] !== 61) {
        eq += 1;
    }
    if (eq >= len || bytes[eq] === 10) {
        return afterLine(bytes, eq);
    }
    let keyEnd = eq;
    while (keyEnd > pos && isHorizontal(bytes[keyEnd - 1])) {
        keyEnd -= 1;
    }
    if (keyEnd === pos) {
        return afterLine(bytes, eq);
    }
    const key = bytesToText(bytes, pos, keyEnd);
    return parseValue(bytes, eq + 1, key, values);
}

function parseValue(bytes: uint8[], start: uint32, key: string, values: mut<Map<string, string>>): uint32 {
    const len = bytes.len();
    let pos = start;
    let shifted = false;
    while (pos < len && isHorizontal(bytes[pos])) {
        pos += 1;
        shifted = true;
    }
    if (shifted && pos < len && bytes[pos] === 10) {
        pos += 1;
        pos = skipHorizontal(bytes, pos);
    }
    if (pos >= len) {
        values.set(key, "");
        return len;
    }
    if (bytes[pos] === 10) {
        values.set(key, "");
        return pos + 1;
    }
    const quote = bytes[pos];
    if (quote === 34 || quote === 39 || quote === 96) {
        let end = pos + 1;
        while (end < len && bytes[end] !== quote) {
            end += 1;
        }
        if (end < len) {
            const value = bytesToText(bytes, pos + 1, end);
            values.set(key, quote === 34 ? value.replaceAll("\\n", "\n") : value);
            return afterLine(bytes, end + 1);
        }
    }
    return parseBare(bytes, pos, key, values);
}

function parseBare(bytes: uint8[], start: uint32, key: string, values: mut<Map<string, string>>): uint32 {
    const len = bytes.len();
    let end = start;
    while (end < len && bytes[end] !== 10 && bytes[end] !== 35) {
        end += 1;
    }
    let trimmedEnd = end;
    while (trimmedEnd > start && isHorizontal(bytes[trimmedEnd - 1])) {
        trimmedEnd -= 1;
    }
    values.set(key, bytesToText(bytes, start, trimmedEnd));
    return afterLine(bytes, end);
}

function bytesToText(bytes: uint8[], start: uint32, end: uint32): string {
    return fromBytes(bytes.slice(start, end)) ?? "";
}

function skipHorizontal(bytes: uint8[], start: uint32): uint32 {
    const len = bytes.len();
    let pos = start;
    while (pos < len && isHorizontal(bytes[pos])) {
        pos += 1;
    }
    return pos;
}

function afterLine(bytes: uint8[], start: uint32): uint32 {
    const len = bytes.len();
    let pos = start;
    while (pos < len && bytes[pos] !== 10) {
        pos += 1;
    }
    if (pos < len) {
        return pos + 1;
    }
    return len;
}

function isHorizontal(byte: uint8): boolean {
    return byte === 32 || byte === 9;
}

function hasExportPrefix(bytes: uint8[], start: uint32): boolean {
    return bytes.len() - start >= 7 && bytesToText(bytes, start, start + 7) === "export ";
}

function sortMap(source: Map<string, string>): Map<string, string> {
    let keys: string[] = [];
    for (const entry of source) {
        keys.push(entry.key);
    }
    const order = sortedOrder(keys);
    let result = new Map<string, string>();
    for (const index of order) {
        const key = keys[index];
        const value = source.get(key);
        if (value !== null) {
            result.set(key, value);
        }
    }
    return move(result);
}
