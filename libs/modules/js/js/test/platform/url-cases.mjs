// The portable target uses the same data. Node supplies the expected URL result.
import { pairs, changes } from "./urls.mjs";

function values(rows) {
    const separator = "\\x01";
    if (rows.some(row => row.some(item => item?.includes("\x01")))) {
        throw new Error("URL contains the separator");
    }
    return (
        '"' +
        rows
            .flat()
            .map(text => JSON.stringify(text ?? "").slice(1, -1))
            .join(separator) +
        '"'
    );
}

export function urlCases() {
    const setters = Array.from(new Set(changes.map(([, field]) => field)), field => {
        const method = "set" + field[0].toUpperCase() + field.slice(1);
        return `    if (field === "${field}") url.${method}(value);`;
    });
    const parseInputs = pairs.map(([text, base]) => [text, base === null ? "-" : "+" + base]);
    const source = `import { slice, split, start } from "common:text";
import { URL } from "js:url"; import { console } from "js:console";

function parse(text: string, base: string | null): void {
    const url = base === null ? URL.parse(text) : URL.parse(text, base);
    const valid = base === null ? URL.canParse(text) : URL.canParse(text, base);
    if (valid !== (url !== null)) throw new Error("canParse");
    console.log(url === null ? "<invalid>" : url.href());
}

function set(start: string, field: string, value: string): void {
    let url = new URL(start);
${setters.join("\n")}
    console.log(url.href());
}

export function main(): void {
    const first = ${values(parseInputs)}.split("\\x01");
    for (let index: uint32 = 0; index < first.len(); index += 2) {
        const base = first[index + 1];
        const after = base.start().after("+");
        parse(first[index], after === null ? null : base.slice(after));
    }
    const second = ${values(changes)}.split("\\x01");
    for (let index: uint32 = 0; index < second.len(); index += 3) {
        set(second[index], second[index + 1], second[index + 2]);
    }
}`;
    const output = [];
    for (const [text, base] of pairs) {
        const url = URL.parse(text, base ?? undefined);
        output.push(url === null ? "<invalid>" : url.href);
    }
    for (const [start, field, value] of changes) {
        const url = new URL(start);
        url[field] = value;
        output.push(url.href);
    }
    return { source, expected: output.join("\n") + "\n" };
}
