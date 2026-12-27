import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { before, test } from "node:test";
import { caseNames, readCase, selected } from "./cases.mjs";
import { node } from "./command.mjs";
import { complaints, differences } from "./difference.mjs";
import { intended } from "./intended.mjs";
import { respelled } from "./spelling.mjs";
import { translated } from "./translate.mjs";
import { outcome } from "./outcome.mjs";

let folder, command, count = 0;
before(async () => {
    await mkdir(".temp", { recursive: true });
    folder = await mkdtemp(resolve(".temp/replay-test-"));
    // In place of a compiler: a command that runs its last argument, so the source of a case says what happens.
    command = join(folder, "command.mjs");
    await writeFile(command, 'import { resolve } from "node:path";\nawait import(resolve(process.argv.at(-1)));\n');
});

const result = (source, runs = []) => outcome({
    arguments: ["--out", "out", "main.mjs"], files: { "main.mjs": source }, runs,
}, command, join(folder, "case" + (count += 1)));

const accepting = `
    import { mkdirSync, writeFileSync } from "node:fs";
    mkdirSync("out");
    writeFileSync("out/manifest.json", JSON.stringify({ target: "js", program: "example", profile: "Node", start: null, exports: [], bindings: [] }));
    writeFileSync("out/module0.mjs", "export const answer = 42;");
    writeFileSync("run1.mjs", 'import { answer } from "./out/module0.mjs"; console.log(answer, process.env.EXTRA);');
    writeFileSync("run2.mjs", 'throw new RangeError("Bounds");');
`;
const refusing = (...lines) => "process.exitCode = 1; console.error(" + JSON.stringify(lines.join("\n")) + ");";

test("current replay translates the old manifest and the client that reads it", async () => {
    const original = await readCase("examples/transform");
    const { recorded, files } = translated(original);
    assert.equal(recorded.manifest.target, "js");
    assert.match(recorded.manifest.program, /^tsonic-js /);
    assert.equal(recorded.manifest.start, original.recorded.manifest.launcher);
    assert.deepEqual(recorded.manifest.exports, original.recorded.manifest.entries.map(row =>
        ({ ...row, types: row.module.replace(/\.mjs$/, ".d.ts") })));
    assert.match(files["run1.mjs"], /manifest\.json.*\.exports/);
    assert.match(original.files["run1.mjs"], /manifest\.json.*\.entries/);
});

test("an accepted program has its manifest and the output of every run", async () => {
    assert.deepEqual(await result(accepting, [
        { arguments: ["run1.mjs"], environment: { EXTRA: "7" } }, { arguments: ["run2.mjs"], environment: {} },
    ]), {
        result: "accepted", manifest: { target: "js", program: "example", profile: "Node", start: null, exports: [], bindings: [] },
        runs: [{ status: 0, output: "42 7\n", error: null }, { status: 1, output: "", error: "RangeError: Bounds" }],
    });
});

test("a script finds the module of the first entry, and the names of the modules do not matter", async () => {
    const script = 'import { answer } from "./out/@entry"; console.log(answer);';
    const source = `
        import { mkdirSync, writeFileSync } from "node:fs";
        mkdirSync("out");
        const entry = (module, name) => ({ module, name, parameters: [], result: "Direct" });
        const entries = [entry("module2.mjs", "answer"), entry("module0.mjs", "other"), entry("module2.mjs", "again")];
        writeFileSync("out/manifest.json", JSON.stringify({ target: "js", program: "example", profile: "Node", start: null, exports: entries, bindings: [] }));
        writeFileSync("out/module2.mjs", "export const answer = 42;");
    `;
    const found = await outcome({ arguments: ["--out", "out", "main.mjs"], files: { "main.mjs": source, "run.mjs": script },
        runs: [{ arguments: ["run.mjs"], environment: {} }] }, command, join(folder, "case" + (count += 1)));
    assert.deepEqual(found.manifest.exports.map(entry => entry.module), ["module0.mjs", "module1.mjs", "module0.mjs"]);
    assert.deepEqual(found.runs, [{ status: 0, output: "42\n", error: null }]);
});

test("a refused program has its codes and places in order", async () => {
    assert.deepEqual(await result(refusing("main.ts:2:5 SYN11 explained", "  related main.ts:1:1", "a/b.ts:1:7 BODY02 \"x\" explained",
        "main.ts@30 JS_EXPORT explained", " JS_PROVIDER explained", "IN05 utf8 main.ts explained")), {
        result: "refused", diagnostics: [
            { code: "SYN11", place: "main.ts:2:5" }, { code: "BODY02", place: "a/b.ts:1:7" }, { code: "JS_EXPORT", place: "main.ts@30" },
            { code: "JS_PROVIDER", place: null }, { code: "IN05", place: null }],
    });
});

test("a limit of the frontend has its dimension only", async () => {
    assert.deepEqual(await result(refusing("Frontend budget exceeded for evaluationFrames during constant used 256 requested 1 limit 256",
        "  at main.ts@40")), { result: "limited", dimension: "evaluationFrames" });
});

test("a compiler that ends in another way has failed", async () => {
    const error = async source => {
        const { result: kind, error: text } = await result(source);
        assert.equal(kind, "failed");
        return text;
    };
    assert.equal(await error('throw new TypeError("internal");'), "TypeError: internal");
    assert.equal(await error(refusing("main.ts:2:5 SYN11 explained", "TypeError: internal", "    at main")), "TypeError: internal");
    assert.equal(await error(refusing("Usage: tsonic-js")), "Usage: tsonic-js");
    assert.equal(await error("process.exitCode = 1;"), "");
    assert.equal(await error("process.exitCode = 3;"), "status 3");
    assert.equal(await error('process.kill(process.pid, "SIGKILL");'), "ended by a signal or the time limit");
    assert.equal(await error(""), "no manifest");
});

const accepted = {
    result: "accepted",
    manifest: { target: "js", program: "example", profile: "Node", start: null, exports: [{ module: "module0.mjs", name: "go", parameters: ["Cell", "Direct"], result: "Direct" }], bindings: [] },
    runs: [{ status: 0, output: "1\n", error: null }, { status: 1, output: "", error: "Error: x" }],
};
const refused = { result: "refused", diagnostics: [{ code: "SYN11", place: "main.ts:2:5" }, { code: "BODY02", place: null }] };

test("each change of a recorded outcome is one difference", () => {
    const changed = (recorded, change) => {
        const found = structuredClone(recorded);
        change(found);
        return differences(recorded, found);
    };
    assert.deepEqual(changed(accepted, () => {}), []);
    assert.deepEqual(changed(refused, () => {}), []);
    assert.deepEqual(changed(refused, found => { found.diagnostics[0].code = "SYN12"; }),
        [{ at: "diagnostics.0.code", recorded: "SYN11", found: "SYN12" }]);
    assert.deepEqual(changed(refused, found => { found.diagnostics[0].place = "main.ts:2:6"; }),
        [{ at: "diagnostics.0.place", recorded: "main.ts:2:5", found: "main.ts:2:6" }]);
    assert.deepEqual(changed(refused, found => { found.diagnostics.pop(); }),
        [{ at: "diagnostics.1", recorded: { code: "BODY02", place: null }, found: null }]);
    assert.equal(changed(refused, found => { found.diagnostics.reverse(); }).length, 4);
    assert.deepEqual(changed(accepted, found => { found.manifest.exports[0].parameters[1] = "Location"; }),
        [{ at: "manifest.exports.0.parameters.1", recorded: "Direct", found: "Location" }]);
    assert.deepEqual(changed(accepted, found => { found.manifest.extra = 1; }), [{ at: "manifest.extra", recorded: null, found: 1 }]);
    assert.deepEqual(changed(accepted, found => { found.runs[0].output = ""; }), [{ at: "runs.0.output", recorded: "1\n", found: "" }]);
    assert.deepEqual(changed(accepted, found => { found.runs[1].status = 0; }), [{ at: "runs.1.status", recorded: 1, found: 0 }]);
    assert.deepEqual(differences(accepted, refused).map(row => row.at), ["result", "manifest", "runs", "diagnostics"]);
    assert.deepEqual(differences({ result: "limited", dimension: "depth" }, { result: "limited", dimension: "work" }),
        [{ at: "dimension", recorded: "depth", found: "work" }]);
    for (const convention of ["Location", "Direct"]) {
        assert.deepEqual(changed(accepted, found => { found.manifest.exports[0].parameters[0] = convention; }), []);
    }
    assert.equal(changed(accepted, found => { found.manifest.exports[0].parameters[0] = "Other"; }).length, 1);
});

test("a row allows exactly the outcome that it expects", () => {
    const row = { name: "a/b", reason: { document: "x.md", entry: 1 }, expected: recorded => ({ ...recorded, runs: [] }) };
    assert.deepEqual(complaints(accepted, { ...accepted, runs: [] }, row), []);
    assert.deepEqual(complaints(accepted, accepted, row), ["no longer differs, but has a row for x.md: 1"]);
    assert.deepEqual(complaints(accepted, { ...accepted, runs: [], result: "other" }, row),
        ['differs from its row: result: "accepted" expected, "other" found']);
    assert.equal(complaints(accepted, { ...accepted, runs: [] }, undefined).length, 2);
});

test("the command compares the cases that it is given", async () => {
    const name = "exports/aliases/exported-name-selects-one-function";
    const { recorded } = translated(await readCase(name));
    const compare = async (rows, choice = name) => {
        const place = join(folder, "answer" + (count += 1) + ".mjs");
        await writeFile(place, refusing(...rows.map(row => (row.place ?? "") + " " + row.code + " explained")));
        return node(".", ["test/replay/run.mjs", "compare", place, choice]);
    };
    const same = await compare(recorded.diagnostics);
    assert.equal(same.status, 0, same.error);
    assert.match(same.output, /^1 cases, 0 with/);
    const other = await compare([{ ...recorded.diagnostics[0], code: "JS_PROVIDER" }]);
    assert.equal(other.status, 1);
    assert.match(other.output, /diagnostics\.0\.code: "JS_EXPORT" expected, "JS_PROVIDER" found/);
    assert.match((await compare([], "exports/absent")).error, /No such case: exports\/absent/);
    assert.deepEqual(selected(["a/b", "a/c", "ab/c"], ["a"]), ["a/b", "a/c"]);
});

test("the table of the differences has the entries of the high-level design, in their order", async () => {
    const list = await readFile(new URL("../spec/current/HLD.md", import.meta.resolve("@tsonic/host/build")), "utf8");
    const section = list.slice(list.indexOf("\n## 11."), list.indexOf("\n## 12."));
    const entries = [...section.matchAll(/^- (.*)$/gm)].map(([, text]) => text).slice(0, -1);
    const table = await readFile("docs/design/lld/08-tests.md", "utf8");
    const rows = [...table.slice(table.indexOf("| Entry | Reason |")).split("\n\n")[0].matchAll(/^\| (.*?) \|/gm)].map(([, text]) => text).slice(2);
    assert.deepEqual(entries.filter((entry, position) => !entry.startsWith(rows[position] ?? "(no row)")), []);
    assert.equal(rows.length, entries.length);
    for (const { name, reason } of intended) if (typeof reason.entry === "string") assert.ok(rows.includes(reason.entry), name);
});

// The records have the spelling of 0.2.0, and blanks where that was longer.
const bare = text => text.replace(/\s/g, "");

test("the corpus is complete", async () => {
    const names = await caseNames(), texts = new Set();
    assert.ok(names.length > 0);
    for (const name of names) {
        const { arguments: words, files, runs, recorded } = await readCase(name);
        for (const word of words) if (/\.(?:ts|json)$/.test(word)) assert.ok(word in files, name + " has no " + word);
        assert.match(recorded.result, /^(?:accepted|refused|limited)$/, name);
        assert.equal(recorded.runs?.length ?? 0, recorded.result === "accepted" ? runs.length : 0, name);
        for (const [file, content] of Object.entries(files)) if (file.endsWith(".ts") && typeof content === "string") texts.add(bare(respelled(content)));
    }
    for (const file of (await readdir("examples", { recursive: true })).filter(name => name.endsWith(".ts"))) {
        assert.ok(texts.has(bare(await readFile("examples/" + file, "utf8"))), "no case has examples/" + file);
    }
    const design = await readFile("docs/design/lld/08-tests.md", "utf8"), entries = design.slice(design.indexOf("Differences from 0.2.0"));
    for (const { name, reason, expected } of intended) {
        assert.ok(names.includes(name), "a row for a case that does not exist: " + name);
        if (typeof reason.entry === "number") assert.ok(entries.includes("\n" + reason.entry + ". "), name);
        const { recorded } = translated(await readCase(name));
        assert.ok(differences(recorded, expected(recorded)).length > 0, "a row that expects what was recorded: " + name);
    }
});
