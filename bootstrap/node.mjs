import { chooseLeft, chooseRight } from "./platform/choice.js";
import { invalidRange, isUint32 } from "./platform/core.js";
import * as floats from "./platform/ieee.js";
import * as names from "./platform/names.js";
import * as unicode from "./platform/unicode.js";
import * as wide from "./platform/wide.js";

export { isLeft, leftValue, rightValue } from "./platform/choice.js";
export { invalidRange, isUint32 };
export { concat, decimal, binaryDigits, integerDigits } from "./platform/format.js";
export { createFloatCodec } from "./platform/ieee.js";
export { createNames, nameCount, findName, nameAt } from "./platform/names.js";
export { findUnits, lastUnits, scalarAt, sliceUnits, startsAt, unitLength, validLabel } from "./platform/strings.js";
export { createText, finishText } from "./platform/unicode.js";
export * from "./platform/wide.js";

export function packFloat(base, key, value, single) { return floats.packFloat(base[key], value, single); }
export function unpackFloat(base, key, bits, single) { return floats.unpackFloat(base[key], bits, single); }
export function internName(base, key, name) { return names.internName(base[key], name); }
export function appendText(base, key, part) { unicode.appendText(base[key], part); }
export function appendScalar(base, key, scalar) { unicode.appendScalar(base[key], scalar); }
export function removePart(base, key) { return unicode.removePart(base[key]); }
export function appendDigit(base, key, radix, digit) { wide.appendDigit(base[key], radix, digit); }

export function requestWidth(count) { return BigInt(count); }
export function narrowWidth(width) { return width > 0xffff_ffffn ? null : Number(width); }
export function byteWidth(bytes) { return BigInt(bytes.byteLength); }

// The caller's bytes, if they are a view of a buffer that still exists. No byte is read.
export function holdBytes(bytes) {
    return bytes instanceof Uint8Array && bytes.buffer instanceof ArrayBuffer && !bytes.buffer.detached ? bytes : null;
}

export function hashPair(left, right) {
    const mixed = Math.imul(left, 0x9e3779b1) ^ Math.imul(right, 0x85ebca77);
    return (mixed ^ (mixed >>> 16)) >>> 0;
}

export function decodeSource(bytes, limit) {
    if (!isUint32(limit)) invalidRange("Invalid source byte limit");
    const byteLength = bytes.byteLength;
    if (byteLength > limit) return chooseRight(true);
    try {
        const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
        if (text.length >= 0xffff_ffff) return chooseRight(true);
        return chooseLeft({ text, length: text.length, byteLength });
    } catch (error) {
        if (error instanceof TypeError) return chooseRight(false);
        if (error instanceof RangeError) return chooseRight(true);
        throw error;
    }
}

// The row buffer itself is stable across growth. A mutable result returns
// that buffer with its checked index in the last argument.
export function createList() { return []; }
export function rowCount(rows) { return rows.length; }
// No row is undefined, because `appendRow` and `exchangeRow` refuse that. So every index outside of the list gives undefined.
export function rowAt(rows, index) {
    const row = rows[index];
    if (row === undefined) invalidRange("Invalid list position");
    return row;
}
export function editRow(base, key, index, selector) {
    const rows = base[key];
    rowAt(rows, index);
    selector[0] = index;
    return rows;
}
export function appendRow(base, key, item) {
    const rows = base[key];
    if (rows.length === 0xffff_ffff || item === undefined) invalidRange("Invalid row append");
    rows.push(item);
}
export function exchangeRow(base, key, index, item) {
    const rows = base[key];
    const previous = rowAt(rows, index);
    if (item === undefined) invalidRange("Missing row");
    rows[index] = item;
    return previous;
}
export function replaceRow(base, key, index, item) { exchangeRow(base, key, index, item); }
export function swapRows(base, key, left, right) {
    const rows = base[key];
    const a = rowAt(rows, left);
    rows[left] = rowAt(rows, right);
    rows[right] = a;
}
export function popRow(base, key) {
    const rows = base[key];
    if (rows.length === 0) invalidRange("Empty list");
    return rows.pop();
}
