import { mojoName } from "./bodies.mjs";
import assert from "node:assert/strict";
import { checkReadingSizes } from "../../../../../tests/programs/comparisons/reading-sizes.mjs";

// Slice declarations only for measurement. Preserve the original physical lines
// and each decorator. The shared checker charges the sum of exclusive fragments.
function* declarations(text) {
    const starts = [...text.matchAll(/^(?:@[^\n]*\n)*(?:def|struct) (\w+|`[^`]+`)/gm)];
    for (let i = 0; i < starts.length; i += 1) {
        const start = starts[i];
        const end = starts[i + 1]?.index ?? text.length;
        let last = end;
        while (last > start.index && text.slice(last - 2, last) === "\n\n") {
            last -= 1;
        }
        yield { name: start[1], text: text.slice(start.index, last) };
    }
}

export function readingSpan(number, name, files) {
    const styled = mojoName(name);
    const parts = [];
    let main = false;
    for (const file of files) {
        if (!file.path.endsWith(".mojo")) {
            continue;
        }
        for (const row of declarations(file.text)) {
            const primary = number === 11 ? /^File(?:_[\da-f]{8})?$/.test(row.name) : row.name === styled;
            const exclusive =
                number === 11
                    ? row.name === "close" || /^File_(?:close|init|release)\b/.test(row.name)
                    : row.name.startsWith(styled + "_");
            if (primary) {
                main = true;
            }
            if (primary || exclusive) {
                parts.push(row.text);
            }
        }
    }
    assert.ok(main, "Missing reviewed declaration for " + number + " " + name);
    return { number, name: number === 11 ? "File" : name, text: parts };
}
export function measureReadings(rows, report) {
    return checkReadingSizes("mojo", rows, report);
}
