// Generate a single installed Tsonic client from published examples.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const table = JSON.parse(readFileSync(new URL("./vectors.json", import.meta.url), "utf8"));
const client = readFileSync(new URL("./vectors.ts", import.meta.url), "utf8");
const sizes = { hkdf: 7, hmac: 21, pbkdf2: 6, cbc: 3, ctr: 3, gcm: 18, ecdsa: 24, pss: 3, oaep: 2 };

function cases(name, rows) {
    const type = name[0].toUpperCase() + name.slice(1);
    const columns = Object.keys(rows[0]);
    const fields = columns.map(key => key + ": " + (typeof rows[0][key] === "number" ? "int32" : "string"));
    const calls = rows.map(row => {
        assert.deepEqual(Object.keys(row), columns, row.id);
        const args = columns.map(key => key + ": " + JSON.stringify(row[key]));
        return "    await check" + type + "({ " + args.join(", ") + " });";
    });
    return `type ${type} = { ${fields.join(", ")} };
async function run${type}(): Task<void> {
${calls.join("\n")}
}
`;
}

export function vectorCase(full) {
    assert.deepEqual(Object.keys(table), Object.keys(sizes));
    let source = client;
    const calls = [], ids = new Set();
    for (const [group, list] of Object.entries(table)) {
        assert.equal(list.length, sizes[group], group);
        for (const { id } of list) {
            assert(id && !ids.has(id), id);
            ids.add(id);
        }
        const rows = list.filter(row => full || row.iterations !== 16777216);
        source += "\n" + cases(group, rows);
        calls.push("    await run" + group[0].toUpperCase() + group.slice(1) + "();");
    }
    source += "\nexport async function main(): Task<void> {\n" + calls.join("\n") + "\n}\n";
    return { source, expected: "" };
}
