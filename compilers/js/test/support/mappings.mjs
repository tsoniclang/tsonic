import assert from "node:assert/strict";

// A reader of the field `mappings` of a source map, from the description of the standard and without the code of the printer.
const digits = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function numbers(segment) {
    const found = [];
    let value = 0n,
        shift = 0n;
    for (const letter of segment) {
        const digit = digits.indexOf(letter);
        assert.notEqual(digit, -1, "no digit: " + letter);
        value |= BigInt(digit & 31) << shift;
        shift += 5n;
        if (digit >= 32) {
            continue;
        }
        found.push(Number(value & 1n ? -(value >> 1n) : value >> 1n));
        value = shift = 0n;
    }
    assert.equal(shift, 0n, "a number without an end");
    return found;
}

// For each line of the output its segments { column, source }. `source` is [line, column], or null for a segment without one.
export function decoded(mappings) {
    let index = 0,
        line = 0,
        column = 0;
    return mappings.split(";").map(row => {
        let at = 0;
        return row === ""
            ? []
            : row.split(",").map(segment => {
                  const parts = numbers(segment);
                  assert.ok(parts.length === 1 || parts.length === 4, segment);
                  assert.ok(at + parts[0] >= at, "a segment before the last one");
                  at += parts[0];
                  if (parts.length === 1) {
                      return { column: at, source: null };
                  }
                  index += parts[1];
                  assert.ok(index >= 0);
                  line += parts[2];
                  column += parts[3];
                  assert.ok(line >= 0 && column >= 0);
                  return { column: at, index, source: [line, column] };
              });
    });
}

// The place in the source of a place in the output. Only a segment of the same line counts, as the standard says.
export function sourceOf(rows, line, column) {
    return rows[line]?.findLast(segment => segment.column <= column)?.source ?? null;
}

// The line and the column of an offset in a text.
export function placeAt(text, offset) {
    const before = text.slice(0, offset).split("\n");
    return [before.length - 1, before.at(-1).length];
}

// The same source on the byte host, the JavaScript host and the native command.
export const unicodeSource = [
    "function take(text: string, n: int32): void { if (n < 0) throw new Error(text); }",
    "function π漢𝒳(): int32 { return 1; }",
    'export function main(): void { take("é漢😀\\u2028a\\u2029b\\n\\u0001c", π漢𝒳()); }',
].join("\r\n");
export const unicodeError = unicodeSource.replace(", π漢𝒳());", ", missing());");
