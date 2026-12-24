// Writes src/evaluate/letter-rows.ts from the Unicode data of the Node that runs it.
import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export const version = "17.0";

const points = text => Array.from(text, character => character.codePointAt(0));
const digits = (value, width) => value.toString(36).padStart(width, "0");

function* letters() {
    for (let code = 0; code < 0x110000; code += 1) if (code < 0xd800 || code > 0xdfff) yield code;
}

// Neighbours whose distance is 1 or 2 and that change by the same amount: first, count, distance, sign and amount.
function ranges(changes) {
    const rows = [];
    for (let index = 0; index < changes.length;) {
        const [first, amount] = changes[index], distance = changes[index + 1]?.[0] - first;
        let end = index + 1;
        if (distance === 1 || distance === 2) {
            while (end < changes.length && changes[end][1] === amount && changes[end][0] - changes[end - 1][0] === distance) end += 1;
        }
        rows.push(digits(first, 4) + digits(end - index, 2) + (end === index + 1 ? 1 : distance) + (amount < 0 ? "-" : "+") + digits(Math.abs(amount), 4));
        index = end;
    }
    return rows;
}

function mapping(change) {
    const single = [], several = [];
    for (const code of letters()) {
        const text = String.fromCodePoint(code), changed = points(change(text));
        if (changed.length > 1) several.push([code, ...changed, 0, 0].slice(0, 4).map(value => digits(value, 4)).join(""));
        else if (changed[0] !== code) single.push([code, changed[0] - code]);
    }
    return { single: ranges(single), several };
}

// The characters with a property: first and count.
function having(property) {
    const pattern = new RegExp(`\\p{${property}}`, "u"), rows = [];
    let first = 0, count = 0;
    for (const code of letters()) {
        const has = pattern.test(String.fromCodePoint(code));
        if (has && count > 0) count += 1;
        else if (has) [first, count] = [code, 1];
        else if (count > 0) {
            rows.push(digits(first, 4) + digits(count, 2));
            count = 0;
        }
    }
    return rows;
}

function table(comment, name, rows) {
    const width = Math.floor(120 / rows[0].length), lines = [];
    for (let index = 0; index < rows.length; index += width) lines.push(`    appendText(rows, "${rows.slice(index, index + width).join("")}");\n`);
    return `// ${comment}\nexport function ${name}(): string {\n    let rows = createText();\n${lines.join("")}    return finishText(rows);\n}\n`;
}

export function letterRows() {
    if (process.versions.unicode !== version) throw new Error(`This Node has Unicode ${process.versions.unicode}, and the language ${version}`);
    const upper = mapping(text => text.toUpperCase()), lower = mapping(text => text.toLowerCase());
    return [
        `// The letters of Unicode ${version}, written by scripts/letters.mjs. Every row has the same width, and the numbers have the base 36.\n`
            + "import { appendText, createText, finishText } from \"../platform/unicode.js\";\n",
        table("First letter, count, distance, sign and amount of what becomes one upper case letter.", "upperRows", upper.single),
        table("The same for lower case.", "lowerRows", lower.single),
        table("A letter and up to three that it becomes in upper case.", "upperGroups", upper.several),
        table("The same for lower case.", "lowerGroups", lower.several),
        table("First character and count of those with the property Cased.", "casedRows", having("Cased")),
        table("The same for Case_Ignorable.", "ignoredRows", having("Case_Ignorable")),
    ].join("\n");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    await writeFile(new URL("../src/evaluate/letter-rows.ts", import.meta.url), letterRows());
}
