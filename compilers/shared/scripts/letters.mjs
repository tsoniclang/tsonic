// Writes src/syntax/tokens/name-rows.ts from the pinned TypeScript.
import { writeFile } from "node:fs/promises";
import ts from "typescript";
import { rangesOf } from "./unicode.mjs";

const digits = (value, width) => value.toString(36).padStart(width, "0");

// First character and count. A count has two digits, so a long range has several rows.
function counted(ranges) {
    const rows = [],
        most = 36 ** 2 - 1;
    for (const [first, last] of ranges) {
        for (let start = first; start <= last; start += most) {
            rows.push(digits(start, 4) + digits(Math.min(most, last - start + 1), 2));
        }
    }
    return rows;
}

const table = (comment, name, rows) => `// ${comment}\nexport const ${name}: string = "${rows.join("")}";\n`;

const head = (what, unicode) =>
    `// ${what} of Unicode ${unicode}, written by scripts/letters.mjs. Every row has the same width, and the numbers have the base 36.\n`;

// The characters behind ASCII that TypeScript accepts in a name.
export function nameRows() {
    const accepted = asks => counted(rangesOf(code => code > 0x7f && asks(code, ts.ScriptTarget.ESNext)));
    return [
        head("The characters of names", "15.1"),
        table("First character and count of those that begin a name.", "nameStarts", accepted(ts.isIdentifierStart)),
        table("The same for those that go on with it.", "nameParts", accepted(ts.isIdentifierPart)),
    ].join("\n");
}

if (import.meta.main) {
    await writeFile(new URL("../src/syntax/tokens/name-rows.ts", import.meta.url), nameRows());
}
