import { decodeSource } from "../../dist/platform/utf8.js";
import { leftValue } from "../../dist/platform/choice.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { fits } from "../../dist/model/range.js";
import { SourceCursor } from "../../dist/model/source.js";
import { type SourceText } from "../../dist/platform/text.js";

const maximum = 0xffff_ffff;
const encoder = new TextEncoder();

function sourceOf(text: string): SourceText {
    const bytes = encoder.encode(text);
    const source = leftValue(decodeSource(bytes, bytes.length));
    return source;
}

test("admitted unsigned ranges handle exact ends without adding through overflow", () => {
    assert.deepEqual([
        fits(10, 0, 10), fits(4, 6, 10), fits(11, 0, 10), fits(maximum - 1, 4, maximum),
    ], [true, true, false, false]);
    assert.equal(fits(0, maximum, maximum), true);
    assert.equal(fits(maximum, 0, maximum), true);
    assert.equal(fits(maximum, 1, maximum), false);
    for (let length = 0; length <= 32; length += 1) {
        for (let start = 0; start <= 33; start += 1) {
            for (let width = 0; width <= 33; width += 1) {
                assert.equal(fits(start, width, length), start + width <= length);
            }
        }
    }
});

test("a diagnostic offset can address a code unit but a scalar or text slice cannot split a pair", () => {
    const source = sourceOf("a😃é");
    assert.equal(source.scalarAt(1), 0x1f603);
    assert.equal(source.scalarAt(2), null);
    assert.equal(source.scalarAt(3), 0xe9);
    assert.equal(source.scalarAt(4), null);
    assert.equal(source.matches(1, 3, "😃"), true);
    assert.equal(source.matches(1, 2, "\ud83d"), false);
    assert.equal(source.matches(2, 3, "\ude03"), false);
    assert.equal(source.matches(2, 2, ""), false);
    assert.equal(source.matches(4, 4, ""), true);
    assert.equal(source.matches(4, 5, "a"), false);
    assert.equal(source.matches(1, 0, ""), false);
    assert.equal(source.matches(3, 4, "e\u0301"), false);
    const cursor = new SourceCursor(source);
    cursor.read();
    cursor.read();
    assert.equal(cursor.columnAt(2), 2);
});

test("line zero is a real success; an unscanned offset carries the actual scanned limit", () => {
    const cursor = new SourceCursor(sourceOf("a\nb"));
    const first = cursor.lineAt(0);
    const missing = cursor.lineAt(1);
    assert.equal(first.ordinal(), 0);
    assert.equal(first.scannedLimit(), null);
    assert.equal(missing.ordinal(), null);
    assert.equal(missing.scannedLimit(), 0);
    assert.equal(cursor.columnAt(1), null);
    assert.equal(cursor.read(), 97);
    assert.equal(cursor.lineAt(1).ordinal(), 0);
    assert.equal(cursor.lineAt(2).scannedLimit(), 1);
    assert.equal(cursor.read(), 10);
    assert.equal(cursor.lineAt(2).ordinal(), 1);
    assert.equal(cursor.columnAt(2), 0);
    assert.equal(first.ordinal(), 0);
    assert.equal(missing.scannedLimit(), 0);
});

test("one traversal tracks UTF-8 bytes, UTF-16 diagnostics and complete line breaks independently", () => {
    for (const text of ["", "\r", "\r\n", "\r\r\n\n", "\uFEFF\0é水😃\r\nx\u2028y\u2029\rz\n", "𐐀\r\né😃!"]) {
        const source = sourceOf(text);
        const cursor = new SourceCursor(source);
        let offset = 0;
        let bytes = 0;
        for (const scalar of text) {
            assert.equal(cursor.read(), scalar.codePointAt(0));
            offset += scalar.length;
            bytes += encoder.encode(scalar).length;
            assert.equal(cursor.position(), offset);
            assert.equal(cursor.bytePosition(), bytes);
        }
        assert.equal(cursor.read(), null);
        assert.equal(cursor.read(), null);
        assert.equal(cursor.position(), source.length);
        assert.equal(cursor.bytePosition(), source.byteLength);
        const starts = [0];
        for (const match of text.matchAll(/\r\n|[\r\n\u2028\u2029]/gu)) starts.push(match.index + match[0].length);
        for (let point = 0; point <= text.length; point += 1) {
            const line = starts.findLastIndex(start => start <= point);
            const start = starts[line];
            assert.ok(start !== undefined);
            assert.equal(cursor.lineAt(point).ordinal(), line);
            assert.equal(cursor.columnAt(point), point - start);
        }
        assert.equal(cursor.lineAt(maximum).scannedLimit(), source.length);
    }
});

test("line starts survive repeated growth through a final empty line", () => {
    const cursor = new SourceCursor(sourceOf("\n".repeat(65_536)));
    while (cursor.read() !== null) continue;
    for (const offset of [0, 32_768, 65_535, 65_536]) {
        assert.equal(cursor.lineAt(offset).ordinal(), offset);
        assert.equal(cursor.columnAt(offset), 0);
    }
});
