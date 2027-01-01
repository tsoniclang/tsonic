// Each module keeps one case's declarations and calls together. Separate modules can reuse
// the same entry and class names while sharing one installed application and its driver.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

import { buildInstalled, emitInstalled, generated } from "../../command/installed.mjs";
import { join, limited, memoryCheck, scratch } from "../../support/build.mjs";

const here = new URL(".", import.meta.url);
const contracts = new URL("../../../../../libs/test/contracts/language/", here);
const read = (folder, name) => readFileSync(new URL(name, folder), "utf8");

function* cases(folder, file) {
    const { rules } = JSON.parse(read(folder, file + ".json"));
    for (const rule of rules) {
        for (const row of rule.cases.filter(item => !item.refused)) {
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
        272,
    );
    rows.push(...cases(contracts, "concurrency/waiting/optional-owners"));
    rows.push(...cases(contracts, "ownership/transfers/spare-text"));
    return rows;
}

// The accepted cases of the language contract, which need the library.
export function accepted(...files) {
    return files.flatMap(file => [...cases(contracts, file)]);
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

function optional(source, name) {
    return new RegExp("export function " + name + "\\s*\\([^)]*\\)\\s*:[^{]*\\| null").test(source);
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
        : [
              ...(expected !== null && optional(row.source, request.call) ? [result + " === null"] : []),
              result + " !== " + JSON.stringify(expected),
          ];
    return `const ${result} = ${call}; if (${changes.join(" || ")}) { ${failure} }`;
}

function application(rows) {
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
        const units = row.boundary ? [row.calls] : row.calls.map(request => [request]);
        let source = row.source;
        const names = [];
        for (const [offset, group] of units.entries()) {
            const id = "exercise" + calls.length;
            names.push(id);
            const asynchronous = group.some(request => waits(row.source, request.call));
            const declaration = asynchronous
                ? "async function " + id + "(): Task<void>"
                : "function " + id + "(): void";
            const checks = group.map((request, i) => check(row, request, i + offset));
            source += "\nexport " + declaration + " {\n" + checks.join("\n") + "\n}";
            calls.push({ id, asynchronous, name: row.name + " call " + (offset + 1) });
        }
        files["unit" + index + ".ts"] = source;
        imports.push(`import { ${names.join(", ")} } from "./unit${index}";`);
    }
    const entry = calls.some(call => call.asynchronous) ? "async function main(): Task<void>" : "function main(): void";
    const lines = [];
    if (calls.length > 1) {
        imports.push('import { argv } from "common:process/current";');
        lines.push("const selected = argv()[2];");
    }
    for (const { id, asynchronous } of calls) {
        const invoke = (asynchronous ? "await " : "") + id + "();";
        lines.push(calls.length === 1 ? invoke : `if (selected === "${id}") { ${invoke} return; }`);
    }
    if (calls.length > 1) {
        lines.push('throw new Error("Unknown exercise");');
    }
    files["main.ts"] = imports.join("\n") + "\nexport " + entry + " {\n" + lines.join("\n") + "\n}";
    return { files, calls };
}

export async function runInstalledCases(name, rows, { inspect, autoImport } = {}) {
    const { files, calls } = application(rows);
    const output = await emitInstalled(name, files, undefined, autoImport);
    if (inspect) {
        for (const [index, row] of rows.entries()) {
            inspect(row.name, generated(output, "tsonic_program/project/unit" + index));
        }
    }
    const blocks = join(scratch("blocks"), "blocks.o");
    const compiled = limited("cc", ["-O2", "-c", "test/support/blocks.c", "-o", blocks]);
    assert.equal(compiled.code, 0, compiled.errors);
    const link = ["-Xlinker", blocks];
    const env = { ...process.env, TSONIC_BLOCKS: "1" };
    for (const options of [["-O3", ...link], memoryCheck(...link)]) {
        const program = await buildInstalled(output, options);
        for (const call of calls) {
            const result = limited(program, calls.length === 1 ? [] : [call.id], { env }, options);
            assert.equal(result.code, 0, call.name + "\n" + result.errors);
            assert.equal(result.out, "", call.name);
            assert.equal(result.errors, "blocks 0\n", call.name + "\n" + result.errors);
        }
    }
}
