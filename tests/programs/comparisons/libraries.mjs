import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileOfCases } from "../../../compilers/shared/test/cases/read.mjs";
import { libraryDomains } from "./libraries/domains.mjs";
import { observe, sequenceDomains } from "./libraries/sequences.mjs";
import { observed } from "./observations.mjs";

// The digest comes from the upstream implementation, before the independent model supplies any expected values.
function recorded(name, rows, count, digest) {
    assert.equal(rows.length, count, name);
    assert.equal(new Set(rows.map(([args]) => JSON.stringify(args))).size, count, name + " distinct inputs");
    assert.equal(createHash("sha256").update(JSON.stringify(rows)).digest("hex"), digest, name + " upstream results");
}

async function example(name) {
    const [file] = name.split(":");
    const cases = await readFileOfCases(new URL("./", import.meta.url), file);
    assert.equal(cases.length, 1, file);
    assert.equal(cases[0].name, name);
    return cases[0].content;
}

function sequenceClient(entry, inputs) {
    return `import assert from "node:assert/strict";
import { ${entry} as open } from "./out/@entry";
(${observe})(open, ${JSON.stringify(inputs)}, assert);
`;
}

export async function libraries() {
    const projects = new Map();
    for (const [name, domain, count, digest] of libraryDomains) {
        const content = await example(name);
        projects.set(name, () => {
            const calls = [...domain()];
            recorded(
                name,
                calls.map(row => [row.with, row.gives]),
                count,
                digest,
            );
            return observed({ ...content, calls: [...content.calls, ...calls] });
        });
    }
    for (const [name, domain, count, digest] of sequenceDomains) {
        const content = await example(name);
        projects.set(name, () => {
            const inputs = [...domain()];
            recorded(
                name,
                inputs.map(row => [row.args, row.items]),
                count,
                digest,
            );
            return observed(content, { "sequence.mjs": sequenceClient(content.accepted[0], inputs) });
        });
    }
    return projects;
}
