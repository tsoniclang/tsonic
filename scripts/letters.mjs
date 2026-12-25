// Writes src/evaluate/operations/letter-rows.ts from the data of Unicode, and src/patterns/name-rows.ts from the pinned TypeScript.
import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { rangesOf, unicode, version } from "./unicode.mjs";

const digits = (value, width) => value.toString(36).padStart(width, "0");

// Neighbours whose distance is 1 or 2 and that change by the same amount: first, count, distance, sign and amount.
function single(changes) {
    const rows = [], changed = changes.filter(([, to]) => to.length === 1).map(([first, [to]]) => [first, to - first]);
    for (let index = 0; index < changed.length;) {
        const [first, amount] = changed[index], distance = changed[index + 1]?.[0] - first;
        let end = index + 1;
        if (distance === 1 || distance === 2) {
            while (end < changed.length && changed[end][1] === amount && changed[end][0] - changed[end - 1][0] === distance) end += 1;
        }
        rows.push(digits(first, 4) + digits(end - index, 2) + (end === index + 1 ? 1 : distance) + (amount < 0 ? "-" : "+") + digits(Math.abs(amount), 4));
        index = end;
    }
    return rows;
}

const several = changes => changes.filter(([, to]) => to.length > 1).map(([first, to]) => [first, ...to, 0, 0].slice(0, 4).map(value => digits(value, 4)).join(""));

// First character and count. A count has two digits, so a long range has several rows.
function counted(ranges) {
    const rows = [], most = 36 ** 2 - 1;
    for (const [first, last] of ranges) {
        for (let start = first; start <= last; start += most) rows.push(digits(start, 4) + digits(Math.min(most, last - start + 1), 2));
    }
    return rows;
}

const table = (comment, name, rows) => `// ${comment}\nexport const ${name}: string = "${rows.join("")}";\n`;

const head = (what, unicode) => `// ${what} of Unicode ${unicode}, written by scripts/letters.mjs. Every row has the same width, and the numbers have the base 36.\n`;

export function letterRows() {
    const { upper, lower, cased, ignorable } = unicode();
    return [
        head("The letters", version),
        table("First letter, count, distance, sign and amount of what becomes one upper case letter.", "upperRows", single(upper)),
        table("The same for lower case.", "lowerRows", single(lower)),
        table("A letter and up to three that it becomes in upper case.", "upperGroups", several(upper)),
        table("The same for lower case.", "lowerGroups", several(lower)),
        table("First character and count of those with the property Cased.", "casedRows", counted(cased)),
        table("The same for Case_Ignorable.", "ignoredRows", counted(ignorable)),
    ].join("\n");
}

// The characters behind ASCII that TypeScript accepts in a name.
export function nameRows() {
    const accepted = asks => counted(rangesOf(code => code > 0x7f && asks(code, ts.ScriptTarget.ESNext)));
    return [
        head("The characters of names", "15.1"),
        table("First character and count of those that begin a name.", "nameStarts", accepted(ts.isIdentifierStart)),
        table("The same for those that go on with it.", "nameParts", accepted(ts.isIdentifierPart)),
    ].join("\n");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    await writeFile(new URL("../src/evaluate/operations/letter-rows.ts", import.meta.url), letterRows());
    await writeFile(new URL("../src/patterns/name-rows.ts", import.meta.url), nameRows());
}
