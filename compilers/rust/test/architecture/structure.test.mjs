import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { listing, rules } from "./rules.ts";
import { checkAccess } from "./access.mjs";

// The rules are those of the frontend. The installed `@tsonic/host` is a link to its checkout.
const shared = name => import(new URL("../test/architecture/" + name, import.meta.resolve("@tsonic/host/build")));
const [{ checkStructure, checkFunctions, inspect }, { unused }] = await Promise.all(
    ["rules.ts", "unused.ts"].map(shared),
);

const folders = ["src", "runtime", "reader", "build", "host", "command", "test"];

async function filesOf(folder) {
    if (!existsSync(folder)) {
        return [];
    }
    const rows = await readdir(folder, { recursive: true, withFileTypes: true });
    return rows
        .filter(
            row => row.isFile() && !(folder === "runtime" && row.parentPath === "runtime" && row.name === "Cargo.lock"),
        )
        .map(row => (row.parentPath + "/" + row.name).replaceAll("\\", "/"));
}

// The name that a section has in a link.
function anchor(title) {
    return title
        .trim()
        .toLowerCase()
        .replace(/[^\w\- ]/g, "")
        .replaceAll(" ", "-");
}

function countLines(text) {
    if (text === "") {
        return 0;
    }
    const breaks = text.split("\n").length - 1;
    return breaks + (text.endsWith("\n") ? 0 : 1);
}

test("a folder imports only from earlier ones, and nothing is declared without a use", async () => {
    const files = new Map();
    for (const path of await filesOf("src")) {
        if (path.endsWith(".ts")) {
            files.set(path.slice(4), await readFile(path, "utf8"));
        }
    }
    checkStructure(rules, files);
    checkAccess(files, rules.choices);
    assert.deepEqual(unused(files), []);
});

test("the access rules distinguish safe arguments, raw projections and numeric casts", () => {
    const check = (file, source) => checkAccess(new Map([["emit/" + file + ".ts", source]]), new Map());
    const alias = 'import { Address as At } from "../../tree/expression.js";';
    const runtime = text => checkAccess(new Map([["printer/runtime.ts", text]]), new Map());
    runtime('out.text(").cast()")');
    check("adapters/runtime", 'if (role !== "pointer.cast") return null;');
    assert.throws(() => check("adapters/runtime", 'out.text("pointer.cast")'), /pointer spelling/);
    assert.throws(() => runtime('out.text("pointer.cast")'), /pointer spelling/);
    assert.throws(() => runtime('out.text("other.cast()")'), /pointer spelling/);
    assert.throws(() => runtime('out.text("&raw mut x")'), /pointer spelling/);
    check("adapters/conversion", alias + "new At(at, false, true)");
    check("values/place", alias + "new At(at, write, false)");
    check("values/number", 'new Cast(at, signed ? "i64" : "u64")');
    for (const [file, source, reason] of [
        ["adapters/conversion", alias + "new At(at, false, false)", /raw Address/],
        ["adapters/conversion", alias + "new At(at, false, flag)", /raw Address/],
        ["values/place", "new Address(at, false, true)", /reference Address/],
        ["values/number", 'new Cast(at, "*mut u8")', /numeric/],
        ["values/number", 'new Cast(at, signed ? "i64" : "*const u8")', /numeric/],
        ["values/number", 'new Method(at, "cast_mut")', /pointer method/],
        ["types/struct", "tree.markReference(at)", /markReference/],
        ["operations/map", "tree.bindElement(at)", /bindElement/],
        ["operations/map", "new Element(xs, i, true, site)", /Element/],
        ["operations/call", "new Routine(a, b, c, d, new Convention(false, false, true))", /Convention/],
        ["values/arm", "new expr.VerifiedAccess(at)", /VerifiedAccess/],
        ["values/place", 'out.text("unsafe { &raw mut x }")', /pointer spelling/],
    ]) {
        assert.throws(() => check(file, source), reason);
    }
});

test("a registered label owner must actually declare the choice", () => {
    const files = new Map([["tree/a.ts", "export class A {}"]]);
    checkAccess(files, new Map([["A", "tree/a.ts"]]));
    for (const row of [
        ["B", "tree/a.ts"],
        ["A", "tree/absent.ts"],
    ]) {
        assert.throws(() => checkAccess(files, new Map([row])), /must declare/);
    }
});

test("the Rust writer and its public declarations use only the published program", async () => {
    const { checkTargetReads } = await shared("target-reads.mjs");
    const { target } = await import("../../build/target.mjs");
    const sources = new Map();
    await target.extend(
        (path, bytes) => sources.set(path, bytes.toString()),
        () => {},
    );
    for (const file of [...(await filesOf("build")), ...(await filesOf("command"))]) {
        if (file.endsWith(".ts")) {
            sources.set(file, await readFile(file, "utf8"));
        }
    }
    assert.ok(sources.has(target.target) && sources.has("build/target.d.ts") && sources.has("command/links.ts"));
    for (const contract of target.contracts) {
        assert.ok(sources.has(contract.source));
    }
    // The service build places the bridge projection beside host-command.ts.
    sources.set("build/reader.d.ts", await readFile("../../tools/bridge/compiler/reader.d.ts", "utf8"));
    checkTargetReads(sources);
});

test("the rules refuse a later folder and a stage of the frontend that a program does not refer to", () => {
    const from = path => `import type { A } from "${path}";`;
    inspect(rules, "emit/a.ts", from("../selection/links.js") + from("@core/bodies/body"));
    for (const [file, path] of [
        ["selection/a.ts", "../emit/body.js"],
        ["printer/a.ts", "../emit/slots/operand.js"],
        ["printer/a.ts", "../layout/layout.js"],
        ["emit/a.ts", "../runtime/guard.js"],
        ["tree/a.ts", "@core/bodies/body"],
        ["tree/a.ts", "@core/operations/machine"],
        ["printer/machine.ts", "@core/operations/call"],
        ["tree/instruction.ts", "@types/rows/type-rows"],
        ["emit/a.ts", "@typing/check"],
        ["emit/a.ts", "@names/resolution/scopes"],
    ]) {
        assert.throws(() => inspect(rules, file, from(path)), /imports/);
    }
});

test("the files are the ones in the design", async () => {
    const { written, planned, open } = listing(await readFile("design/hld/01-output.md", "utf8"));
    const files = (await Promise.all(folders.map(filesOf))).flat();
    const listed = new Set(written);
    assert.deepEqual(
        files.filter(file => !listed.has(file) && !open.some(folder => file.startsWith(folder))),
        [],
        "not in the design, or still marked as not written",
    );
    assert.deepEqual(
        written.filter(file => !files.includes(file)),
        [],
        "in the design, but there is no such file",
    );
    assert.equal(new Set([...written, ...planned]).size, written.length + planned.length);
});

test("every link of the designs leads somewhere", async () => {
    const pages = [
        "README.md",
        ...[...(await filesOf("docs")), ...(await filesOf("design"))].filter(path => path.endsWith(".md")),
    ];
    const titles = new Map();
    for (const page of pages) {
        titles.set(
            page,
            new Set([...(await readFile(page, "utf8")).matchAll(/^#+ (.*)$/gm)].map(([, title]) => anchor(title))),
        );
    }
    const wrong = [];
    for (const page of pages) {
        for (const [, link] of (await readFile(page, "utf8")).matchAll(/\]\(([^)\s]*(?:\.md|#)[^)\s]*)\)/g)) {
            if (link.startsWith("https:")) {
                continue;
            }
            const [path, title] = link.split("#"),
                target = path === "" ? page : join(dirname(page), path);
            if (!titles.has(target) && path.startsWith("..") && target.endsWith(".md") && existsSync(target)) {
                const pageText = await readFile(target, "utf8");
                titles.set(
                    target,
                    new Set([...pageText.matchAll(/^#+ (.*)$/gm)].map(([, heading]) => anchor(heading))),
                );
            }
            if (!titles.has(target) || (title !== undefined && !titles.get(target).has(title))) {
                wrong.push(`${page}: ${link}`);
            }
        }
    }
    assert.deepEqual(wrong, []);
    for (const page of pages) {
        assert.ok(countLines(await readFile(page, "utf8")) <= 1050, page);
    }
});

function unit(file) {
    return file.replace(/(?:\.expected\.json|\.d\.ts|\.[^.]+)$/, "");
}

test("folder units and file lengths include native implementations and tests", async () => {
    const units = new Map();
    for (const root of folders) {
        for (const file of await filesOf(root)) {
            const folder = dirname(file);
            if (!units.has(folder)) {
                units.set(folder, new Set());
            }
            units.get(folder).add(unit(file));
            const text = await readFile(file, "utf8");
            assert.ok(countLines(text) <= 1050, file);
            if (/\.(mjs|ts|js)$/.test(file)) {
                checkFunctions(file, text);
            }
            if (root === "test") {
                assert.notEqual(folder, "test", file);
            }
            if (root === "reader" && file.endsWith(".ts")) {
                for (const [, path] of text.matchAll(/ from "([^"]+)"/g)) {
                    if (file === "reader/describe.ts" && path === "node:path") {
                        assert.match(text, /^import \{ resolve \} from "node:path";$/m);
                        continue;
                    }
                    assert.match(path, /^(?:\.\/|@base\/|@platform\/|lang:attributes$)/, file);
                }
            }
        }
    }
    for (const [folder, names] of units) {
        assert.ok(names.size <= 20, folder + " has " + names.size + " units");
    }
});

test("companion files share a unit", () => {
    assert.equal(unit("a/b.expected.json"), unit("a/b.rs"));
    assert.equal(unit("a/b.ts"), unit("a/b.rs"));
    assert.notEqual(unit("a/b.ts"), unit("a/b.test.mjs"));
});

test("projected loans never take exclusive access to the entire arm", async () => {
    for (const path of await filesOf("src/printer")) {
        let text = await readFile(path, "utf8");
        // A verified sequence of stores is the sole writer of its arm. It never produces a projected loan.
        if (path === "src/printer/parts.ts") {
            const start = text.indexOf("export function hold(");
            const end = text.indexOf("\n}", start);
            assert.ok(start >= 0 && end > start);
            const store = text.slice(start, end);
            assert.ok(store.includes('out.text("match &mut ");'));
            text = text.slice(0, start) + store.replace('out.text("match &mut ");', "") + text.slice(end);
        }
        assert.doesNotMatch(text, /match\s+&mut\b|\.as_mut\s*\(|\bref\s+mut\s+arm\b/, path);
    }
});
