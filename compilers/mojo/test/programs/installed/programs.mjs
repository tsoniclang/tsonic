// Each module keeps one case's declarations and calls together. Separate modules can reuse
// the same entry and class names while sharing one installed application and its driver.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const here = new URL(".", import.meta.url);
const contracts = new URL("../../../../../libs/test/contracts/language/", here);
const read = (folder, name) => readFileSync(new URL(name, folder), "utf8");

function* cases(folder, file) {
    const { rules } = JSON.parse(read(folder, file + ".json"));
    for (const rule of rules) {
        for (const row of rule.cases) {
            const name = file + ":" + row.name;
            const source = row.source?.join("\n") ?? read(folder, file + "/" + row.name + ".ts");
            yield { name, calls: row.calls, source, boundary: row.boundary, turn: row.turn };
            if (row.immediate) {
                assert.ok(row.turn, name);
                assert.ok(
                    row.calls.some(
                        call =>
                            call.call === row.immediate.call &&
                            !call.with?.length &&
                            call.gives !== row.immediate.gives,
                    ),
                    name,
                );
                yield {
                    name: name + " (immediate)",
                    calls: [row.immediate],
                    source: source.replace('"./turn"', '"./ready"'),
                };
            }
        }
    }
}

export function programs() {
    const rows = [];
    for (const path of readdirSync(here, { recursive: true }).sort()) {
        if (path.endsWith(".json")) {
            rows.push(...cases(here, path.slice(0, -5).replaceAll("\\", "/")));
        }
    }
    assert.equal(rows.filter(row => row.name.endsWith(" (immediate)")).length, 8);
    assert.equal(
        rows.reduce((sum, row) => sum + row.calls.length, 0),
        270,
    );
    rows.push(...cases(contracts, "concurrency/waiting/optional-owners"));
    rows.push(...cases(contracts, "ownership/transfers/spare-text"));
    return rows;
}

const later = `import { microtask, suspend } from "common:tasks";
function queue(resume: owned<(error: owned<Error | null>) => void>): void {
    microtask(move((): void => { resume(null); }));
}
function detach(): void {}
export function later(): Task<void> { return suspend(queue, detach); }`;

const boundary = `import { attr, native } from "lang:attributes";
import { record as write, notes as read } from "./operations.mojo";
attr(native({ binds: write, fails: false, reenters: false, thread: "program", requires: "nothing" }));
export declare function record(value: int32): void;
attr(native({ binds: read, fails: false, reenters: false, thread: "program", requires: "nothing" }));
export declare function notes(): int32[];`;

function waits(source, name) {
    return new RegExp("export (?:async )?function " + name + "\\s*\\([^)]*\\)\\s*:\\s*Task<").test(source);
}

function check(row, request, index) {
    const args = (request.with ?? []).map(value => JSON.stringify(value));
    const prefix = waits(row.source, request.call) ? "await " : "";
    const call = prefix + request.call + "(" + args.join(", ") + ")";
    const failure = "throw new Error(" + JSON.stringify(row.name + " call " + (index + 1) + " " + request.call) + ");";
    if (request.throws !== undefined) {
        return `{ let caught = false;
            try { ${call}; } catch (error) { caught = error.message === ${JSON.stringify(request.throws)}; }
            if (!caught) { ${failure} }
        }`;
    }
    if (request.gives === undefined) {
        return call + ";";
    }
    const expected = request.gives;
    const result = "observed" + index;
    const changes = Array.isArray(expected)
        ? [result + ".len() !== " + expected.length, ...expected.map((v, i) => result + "[" + i + "] !== " + v)]
        : [result + " !== " + JSON.stringify(expected)];
    return `const ${result} = ${call}; if (${changes.join(" || ")}) { ${failure} }`;
}

export function application(rows) {
    const files = {};
    if (rows.some(row => row.turn)) {
        files["turn.ts"] = later;
    }
    if (rows.some(row => row.name.endsWith(" (immediate)"))) {
        files["ready.ts"] = "export async function later(): Task<void> {}";
    }
    if (rows.some(row => row.boundary)) {
        files["boundary.ts"] = boundary;
        files["operations.mojo"] = read(here, "../../support/boundary/operations.mojo");
    }
    const imports = [];
    const calls = [];
    for (const [index, row] of rows.entries()) {
        const id = "exercise" + index;
        const asynchronous = row.calls.some(request => waits(row.source, request.call));
        const declaration = asynchronous ? "async function " + id + "(): Task<void>" : "function " + id + "(): void";
        const checks = row.calls.map((request, i) => check(row, request, i));
        files["unit" + index + ".ts"] = row.source + "\nexport " + declaration + " {\n" + checks.join("\n") + "\n}";
        imports.push(`import { ${id} } from "./unit${index}";`);
        calls.push((asynchronous ? "await " : "") + id + "();");
    }
    files["main.ts"] = imports.join("\n") + "\nexport async function main(): Task<void> {\n" + calls.join("\n") + "\n}";
    return files;
}
