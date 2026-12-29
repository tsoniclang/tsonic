// Input is https://www.rfc-editor.org/rfc/rfc7541.txt, appendices A and B.
import { readFileSync, writeFileSync } from "node:fs";

const fields = [],
    links = [null, null];
let symbols = 0;
for (const line of readFileSync(process.argv[2], "utf8").split(/\r?\n/u)) {
    const row = /^\s+\| (\d+) +\| ([a-z:-]+) +\| ([^|]*)\|$/u.exec(line);
    if (row && Number(row[1]) === fields.length / 2 + 1) {
        fields.push(row[2], row[3].trim());
    }
    const code = /\( *(\d+)\) +([01|]+) +([0-9a-f]+) +\[ *(\d+)\]/u.exec(line);
    if (!code) {
        continue;
    }
    const bits = code[2].replaceAll("|", "");
    if (Number(code[1]) !== symbols || bits.length !== Number(code[4]) || parseInt(bits, 2) !== parseInt(code[3], 16)) {
        throw new Error(line);
    }
    let node = 0;
    for (let i = 0; i < bits.length; i++) {
        const at = node + Number(bits[i]);
        if (i + 1 === bits.length) {
            if (links[at] !== null) {
                throw new Error("Duplicate code");
            }
            links[at] = 512 + symbols++;
        } else {
            if (links[at] === null) {
                links[at] = links.length;
                links.push(null, null);
            }
            node = links[at];
            if (node >= 512) {
                throw new Error("Non-prefix code");
            }
        }
    }
}
if (fields.length !== 122 || symbols !== 257 || links.length !== 512 || links.includes(null)) {
    throw new Error(`Incomplete RFC tables: ${fields.length} fields, ${symbols} codes`);
}
let source = "// Generated from RFC 7541 appendices A and B by common/scripts/hpack.mjs.\n";
for (const [name, type, values, width] of [
    ["staticFields", "string", fields, 4],
    ["prefixTree", "uint32", links, 16],
]) {
    source += `\nexport function ${name}(): ${type}[] {\n    return [\n`;
    for (let i = 0; i < values.length; i += width) {
        const row = values
            .slice(i, i + width)
            .map(x => JSON.stringify(x))
            .join(", ");
        source += "        " + row + (i + width < values.length ? "," : "") + "\n";
    }
    source += "    ];\n}\n";
}
writeFileSync(new URL("../src/http2/tables.ts", import.meta.url), source);
