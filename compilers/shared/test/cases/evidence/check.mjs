// The adapter runs this in the compiler checkout, after comparing the answers for the whole corpus.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { compileClient } from "../../../bootstrap/client.mjs";
import { build } from "../current.mjs";
import { projectOf } from "../read.mjs";
import { calledCases } from "../runner.mjs";
import { checkBodyForms } from "../../program/bodies.mjs";
import { checkCatalog, checkingForms, definitions } from "./definitions.mjs";

export function checkForms(cases) {
    // The check looks at all cases together, so only the first part of a divided run does it.
    const share = process.env.TSONIC_CASE_PART;
    if (share && !share.startsWith("1/")) {
        return "The first part checks the forms.";
    }
    const input = JSON.stringify(cases.map(row => row.name));
    return execFileSync(process.execPath, [fileURLToPath(import.meta.url)], {
        cwd: fileURLToPath(new URL("../../../", import.meta.url)),
        input,
        timeout: 300000,
        encoding: "utf8",
    }).trim();
}

function namesFor(api, content, names, unseen = null) {
    const project = projectOf(content);
    const { assembly, diagnostics } = api.checkSource(build(api, project));
    const program = assembly?.program ?? null;
    assert.ok(program, JSON.stringify(diagnostics));
    if (unseen?.size) {
        for (const name of api.forms(api.tableTypes(program))) {
            unseen.delete(name);
        }
    }
    const [instance, module] = project.roots[0];
    const root = api.programModules(program).findIndex(row => row.instance === instance && row.module === module);
    const entries = api.programEntries(program),
        found = new Set();
    for (const name of new Set(names)) {
        const entry = entries.findIndex(row => row.root === root && row.name === name);
        assert.notEqual(entry, -1, "No entry " + name);
        for (const form of api.forms(api.observe(program, build(api, project), entry))) {
            found.add(form);
        }
    }
    return found;
}

function compare(required, seen) {
    const missing = [...required].filter(name => !seen.has(name));
    const unexpected = [...seen].filter(name => !required.has(name));
    assert.deepEqual(unexpected, [], "Forms outside the published program " + unexpected.join(", "));
    assert.deepEqual(missing, [], "Missing forms " + missing.join(", "));
}

function controls(api, required) {
    const added = definitions('\nexport const fresh = new ConversionRule("Unobserved");').required;
    assert.throws(() => compare(added, required), /Missing forms Conversion\/Unobserved/);
    const computed = {
        library: true,
        source: [
            'import { comptime } from "lang:comptime";',
            "function size<N extends comptime<uint32>>(): uint32 { const k = N + 1; const a = new int32[k](); return a.slice(0).len(); }",
            "export function run(): uint32 { return size<3>(); }",
        ],
    };
    const closed = namesFor(api, computed, ["run"]);
    assert.ok(closed.has("Kind/kindArray") && !closed.has("Kind/kindStaticValue"));
    const program = api.checkSource(build(api, projectOf(computed))).assembly?.program ?? null;
    assert.throws(() => api.observeOpenSize(program), /Open type in a closed body/);
    const seen = namesFor(
        api,
        {
            library: true,
            source: [
                "interface Shape { count(): int32; other(): int32; }",
                "class Box implements Shape { count(): int32 { return 1; } other(): int32 { let y = 1; while (y < 3) y += 1; return y; } }",
                "function compute<T>(x: T): int32 { let n = 0; for (let i = 0; i < 2; i += 1) n += 1; return n; }",
                "function apply(f: () => int32): int32 { return f(); }",
                "export function run(): int32 { const b: Shape = new Box(); return apply(() => compute<int32>(b.count())); }",
                "export function unused(): int32 { let i = 0; do { i += 1; } while (i < 1); return i; }",
            ],
        },
        ["run"],
    );
    assert.ok(seen.has("Operation/ClosureBuild") && seen.has("Operation/InterfaceBuild"));
    assert.ok(seen.has("Statement/ForLoop") && seen.has("Operation/Loop"));
    assert.ok(!seen.has("Statement/DoLoop") && !seen.has("Statement/WhileLoop"));
    const unused = namesFor(
        api,
        {
            library: true,
            source: [
                "export function run(): int32 { const skip = (): int32 => { let i = 0; while (i < 3) i += 1; return i; }; return 1; }",
            ],
        },
        ["run"],
    );
    assert.ok(
        unused.has("Operation/ClosureBuild") && !unused.has("Statement/WhileLoop") && !unused.has("Operation/Loop"),
    );
}

async function check(names) {
    checkCatalog();
    await checkBodyForms();
    assert.throws(
        () => checkCatalog('\nexport const extra = new BuiltIn("extra", familyList, reading, harmless);'),
        /Published catalog differs/,
    );
    const cases = await calledCases();
    assert.deepEqual(
        names.toSorted(),
        cases.map(row => row.name).sort(),
        "The complete set of cases with calls must run",
    );
    const { text, required } = definitions();
    await mkdir(".temp", { recursive: true });
    const client = (await mkdtemp(".temp/evidence-")) + "/labels.ts";
    await writeFile(client, text);
    const api = await compileClient(client, { roots: ["src/index.ts", "test/cases/evidence/reached.tsonic.ts"] });
    controls(api, required);
    const seen = new Set();
    const unseen = new Set(checkingForms);
    for (const { name, content } of cases) {
        try {
            for (const form of namesFor(
                api,
                content,
                content.calls.map(call => call.call),
                name.startsWith("generics/") ? unseen : null,
            )) {
                seen.add(form);
            }
        } catch (cause) {
            throw new Error("Cannot observe " + name, { cause });
        }
    }
    // The real programs must exercise each form before selection. A leak
    // into any closed value is still an unexpected form, checked by compare.
    assert.deepEqual([...unseen], [], "No type table witness for " + [...unseen].join(", "));
    compare(required, seen);
    console.log(seen.size + " forms observed in " + cases.length + " called cases");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    await check(JSON.parse(readFileSync(0, "utf8")));
}
