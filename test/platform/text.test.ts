import { decodeSource } from "../../dist/platform/utf8.js";
import { leftValue } from "../../dist/platform/choice.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { type SourceText, compareText, validLabel } from "../../dist/platform/text.js";

function sourceOf(text: string): SourceText {
    const bytes = new TextEncoder().encode(text);
    const decoded = leftValue(decodeSource(bytes, bytes.byteLength));
    return decoded;
}

const sample = "\uFEFFae\u0301\r\n\uFFFD😀";
const splitSurrogate = 8;

test("SourceText content and slice", () => {
    const source = sourceOf(sample);
    assert.strictEqual(source.content(), sample);
    assert.strictEqual(source.slice(0, 0), "");
    assert.strictEqual(source.slice(sample.length, sample.length), "");
    assert.strictEqual(source.slice(0, sample.length), sample);
    assert.strictEqual(source.slice(0, 1), "\uFEFF");
    assert.strictEqual(source.slice(1, 3), "ae");
    assert.strictEqual(source.slice(3, 4), "\u0301");
    assert.strictEqual(source.slice(4, 6), "\r\n");
    assert.strictEqual(source.slice(6, 7), "\uFFFD");
    assert.strictEqual(source.slice(7, 9), "😀");
    for (let start = 0; start <= sample.length; start++) {
        for (let end = 0; end <= sample.length; end++) {
            const expected = start <= end && start !== splitSurrogate && end !== splitSurrogate
                ? sample.slice(start, end) : null;
            assert.strictEqual(source.slice(start, end), expected);
        }
    }
    assert.strictEqual(source.slice(-1, 2), null);
    assert.strictEqual(source.slice(0, 1.5), null);
    assert.strictEqual(source.slice(0, sample.length + 1), null);
    assert.strictEqual(source.slice(Number.NaN, 1), null);
});

test("validLabel and compareText", () => {
    assert.strictEqual(validLabel(sample), true);
    assert.strictEqual(validLabel(""), false);
    assert.strictEqual(validLabel("\uD800"), false);
    assert.strictEqual(validLabel("\uDC00"), false);
    assert.strictEqual(validLabel("a\uD800b"), false);
    assert.strictEqual(validLabel("\u00e9"), true);
    assert.strictEqual(validLabel("e\u0301"), true);
    assert.strictEqual(compareText("\u00e9", "e\u0301"), 1);
    assert.strictEqual(compareText("e\u0301", "\u00e9"), -1);
    assert.strictEqual(compareText(sample, sample), 0);
    assert.strictEqual(compareText("😀", "\uFFFD"), -1);
    assert.strictEqual(compareText("\uFFFD", "😀"), 1);
});
