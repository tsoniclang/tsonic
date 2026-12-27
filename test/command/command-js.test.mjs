import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, rename, symlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { compilerIndex, loadCompiler } from "../../scripts/load-compiler.mjs";
import { commandPackage } from "../../scripts/command-package.mjs";
import { startText } from "../../scripts/first-command.mjs";
import { unicodeError, unicodeSource } from "../support/mappings.mjs";
import { command as program } from "../support/project.mjs";

const shared = path => import(new URL("../test/cases/command/" + path, import.meta.resolve("@tsonic/host/build")));
const { casesOf, exercise, launch } = await shared("cases.mjs");
const { treeOf } = await shared("tree.mjs");
const execute = (path, words, cwd) => launch(process.execPath, [path], cwd, words);
const native = process.env.TSONIC_JS_NATIVE;
function command(cwd, words) {
    if (words[0] === "node") return launch(process.execPath, [], cwd, words.slice(1));
    return native ? launch(native, [], cwd, words) : execute(program, words, cwd);
}

// The command `tsonic-js` itself, with packages, native files and Node.
const contract = "test/command/js";
await mkdir(".temp", { recursive: true });
const folder = await mkdtemp(resolve(".temp/command-js-"));
const { version } = JSON.parse(await readFile("package.json", "utf8"));

const { checkPackages } = await shared("packages.mjs");
checkPackages(folder, {
    name: "js", version, command, handbook: "javascript", next: "node out/js/start.mjs",
    prepare: cwd => writeFile(join(cwd, "package.json"), '{"type":"module"}'),
    start: cwd => execute("out/js/start.mjs", [], cwd),
});

for (const file of (await readdir(contract)).sort()) {
    const cases = casesOf(await readFile(join(contract, file), "utf8"));
    test("the cases of " + file, { concurrency: 4 }, async context => {
        await Promise.all(cases.map((row, number) => context.test(row.title, () =>
            exercise(command, row, join(folder, file + "-" + number)))));
    });
}

test("the printed command runs with a quoted output path", async () => {
    const at = join(folder, "quoted");
    await mkdir(join(at, "src"), { recursive: true });
    const output = "-my team's build/{target}";
    await writeFile(join(at, "package.json"), '{"type":"module"}');
    await writeFile(join(at, "src/main.ts"), "export function main(): void {}\n");
    await writeFile(join(at, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["js"], output }));
    const built = await command(at, ["build"]);
    assert.equal(built.code, 0, built.errors);
    const line = built.output.trimEnd().split("\n").at(-1);
    assert.equal(line, "node './-my team'\\''s build/js/start.mjs'");
    const result = await launch("sh", ["-c"], at, [line]);
    assert.equal(result.code, 0, result.errors);
});

test("the command package finds its native files through linked script and output folders", async () => {
    const scripts = join(folder, "scripts"), parent = join(folder, "deep", "inside"), link = join(folder, "link");
    await symlink(resolve("scripts"), scripts, "dir");
    await mkdir(parent, { recursive: true });
    await symlink(parent, link, "dir");
    const result = await execute(join(scripts, "command-package.mjs"), [join(link, "package")], folder);
    assert.equal(result.code, 0, result.errors);
    const reader = await import(join(parent, "package/src/backend/command/reader.mjs"));
    assert.equal(reader.Reader, (await import("../../command/reader.mjs")).Reader);
});

test("the command builds itself, and the result builds the same", async () => {
    const whole = join(folder, "whole"), made = join(whole, "out/js");
    await commandPackage(whole);
    const written = { code: 0, output: "Wrote out/js\n", errors: "" };
    // One generation alone took a minute under load. Keep the usual limit for ordinary projects.
    const build = (executable, ...prefix) => launch(executable, prefix, whole, ["build"], { timeout: 5 * 60_000 });
    assert.deepEqual(await build(process.execPath, program), written);
    if (native) {
        const reference = await treeOf(made);
        await rename(made, join(whole, "out/reference"));
        assert.deepEqual(await build(native), written);
        const generated = await treeOf(made);
        assert.deepEqual(Object.keys(generated), Object.keys(reference));
        assert.deepEqual(Object.keys(reference).filter(file => reference[file] !== generated[file]), []);
    }
    // The output has relative paths, so the first result moves to a folder at the same depth.
    await rename(made, join(whole, "out/first"));
    const { exports: entries } = JSON.parse(await readFile(join(whole, "out/first/manifest.json"), "utf8"));
    await writeFile(join(whole, "out/start.mjs"), startText(entries, "./first"));
    assert.deepEqual(await build(process.execPath, join(whole, "out/start.mjs")), written);
    const first = await treeOf(join(whole, "out/first")), second = await treeOf(made);
    assert.deepEqual(Object.keys(second), Object.keys(first));
    assert.ok(Object.keys(first).length > 500);
    assert.deepEqual(Object.keys(first).filter(path => first[path] !== second[path]), []);
    // The package has the same modules. Its build writes no maps, and it names the native files and the sources of its library
    // from another folder. With the names of these sources the numbers of a tag can change.
    const plain = text => text.replace(/^\/\/# sourceMappingURL=.*\n/m, "").replace(/^(import .* from) "(?:\.\.\/.*|\.\/platform\.mjs)";$/gm, '$1 "native";')
        .replace(/^const site = .*node-js.*$/m, "const site = library;").replace(/\btag(: | === )\d+/g, "tag$1n");
    const modules = Object.keys(first).filter(path => /^module\d+\.mjs$/.test(path)), installed = await treeOf("dist/compiler");
    assert.deepEqual(Object.keys(installed).filter(path => /^module\d+\.mjs$/.test(path)), modules);
    assert.deepEqual(modules.filter(path => plain(installed[path]) !== plain(first[path])), []);
});

test("the file that starts the command is the one that a program gets", async () => {
    const at = join(folder, "start");
    await mkdir(at);
    await writeFile(join(at, "tsonic.json"), '{ "main": "main.ts", "targets": ["js"], "source": "." }');
    await writeFile(join(at, "main.ts"), "export function main(): void {}\n");
    assert.equal((await command(at, ["build"])).code, 0);
    assert.equal(startText([{ name: "main", module: "module0.mjs" }], "."), await readFile(join(at, "out/js/start.mjs"), "utf8"));
});

if (native) test("the native host needs Node only for JavaScript and identifies the requesting file", async () => {
    const at = join(folder, "without-node"), empty = join(at, "empty");
    await mkdir(join(at, "src"), { recursive: true });
    await mkdir(empty);
    const env = { ...process.env, PATH: empty };
    const run = word => launch(native, [], at, [word], { env });
    const source = join(at, "src/main.ts");
    await writeFile(join(at, "tsonic.json"), '{ "main": "src/main.ts", "targets": ["js"] }');
    await writeFile(source, unicodeSource);
    assert.deepEqual(await run("check"), await execute(program, ["check"], at));
    assert.equal((await run("build")).code, 0);
    const made = join(at, "out/js");
    const files = await treeOf(made);
    assert.equal((await execute(program, ["build"], at)).code, 0);
    assert.deepEqual(files, await treeOf(made));
    await writeFile(source, unicodeError);
    const diagnostic = await execute(program, ["check"], at);
    assert.match(diagnostic.errors, /BIND04/);
    assert.deepEqual(await run("check"), diagnostic);

    await writeFile(source, 'import { show } from "./native";\nexport function main(): void { show(1); }');
    await writeFile(join(at, "src/native.ts"), "export declare function show(value: int32): void;");
    await writeFile(join(at, "src/native.rules.json"), JSON.stringify({
        show: { fails: false, thread: "any", requires: "nothing", inputs: [{}] },
    }));
    await writeFile(join(at, "src/native.mjs"), "export function show(value) { console.log(value); }");
    const missing = await run("build");
    assert.notEqual(missing.code, 0);
    assert.match(missing.errors, /^[^\n]*native\.mjs[^\n]*node[^\n]*\n$/);
    const launcher = join(empty, "node");
    await writeFile(launcher, [
        "#!/bin/sh",
        'if [ -z "$HOME" ] || [ "$TEST_TOOLCHAIN" != "active" ]; then echo "missing environment" >&2; exit 19; fi',
        'exec "$TEST_NODE" "$@"', "",
    ].join("\n"), { mode: 0o755 });
    const toolchain = { ...env, HOME: at, TEST_NODE: process.execPath, TEST_TOOLCHAIN: "active" };
    const installed = await launch(native, [], at, ["build"], { env: toolchain });
    assert.equal(installed.code, 0, installed.errors);
    assert.deepEqual(await execute("out/js/start.mjs", [], at), { code: 0, output: "1\n", errors: "" });
});

test("the shared two-arrows case emits host calls without a device or kernel function", async () => {
    const { readCases } = await shared("../read.mjs");
    const [{ content: { modules } }] = await readCases(["modules/kernels/calls:two-arrows"]);
    const entry = modules.find(item => item.module === "entry.ts");
    const host = modules.find(item => item.module === "native.ts");
    const at = await sourceProject("two-arrows", [
        'import { run } from "./entry";',
        'export function main(): void { run(); }',
    ]);
    for (const row of [entry, host]) await writeFile(join(at, "src", row.module), row.text);
    const facts = Object.fromEntries(host.named.map(row => [row.name, row.facts]));
    await writeFile(join(at, "src/native.rules.json"), JSON.stringify(facts));
    await writeFile(join(at, "src/native.mjs"), [
        "export function each(kernel) {",
        "    if (kernel !== null) throw new Error('Unexpected host function');",
        "    console.log('no device');",
        "}",
    ].join("\n"));
    const result = await command(at, ["build"]);
    assert.equal(result.code, 0, result.errors);
    assert.deepEqual(await execute("out/js/start.mjs", [], at), { code: 0, output: "no device\nno device\n", errors: "" });
});

test("a checked kernel supplies no JavaScript callable, while a shared helper still runs on the host", async () => {
    const at = join(folder, "kernels");
    await mkdir(join(at, "src"), { recursive: true });
    await writeFile(join(at, "tsonic.json"), '{ "main": "src/main.ts", "targets": ["js"] }');
    await writeFile(join(at, "src/kernel.ts"), [
        "export declare class At implements ImplicitlyCopyable { readonly index: uint32; }",
        "export declare function launch(n: uint32, fn: (at: At) => void): void;",
        "export declare function deviceOnly(value: uint32): void;",
    ].join("\n"));
    await writeFile(join(at, "src/kernel.rules.json"), JSON.stringify({
        At: { category: "value", device: true },
        launch: { thread: "program", requires: "nothing", fails: true, reenters: false, inputs: [
            {}, { escapes: "no", calls: ["during", "repeated"], accepts: "kernel" },
        ] },
        deviceOnly: { thread: "any", requires: "nothing", fails: false, reenters: false, inputs: [{}], device: true },
    }));
    // There is deliberately no host implementation of deviceOnly.
    await writeFile(join(at, "src/kernel.mjs"), [
        "export function launch(n, fn) {",
        "    if (fn !== null) throw new Error('kernel escaped');",
        "    console.log(n);",
        "}",
    ].join("\n"));
    await writeFile(join(at, "src/main.ts"), [
        'import { type At, launch, deviceOnly } from "./kernel";',
        "function double(n: uint32): uint32 { return n * 2; }",
        "function named(at: At): void { deviceOnly(double(at.index)); }",
        "function forward(fn: (at: At) => void): void { launch(1, fn); }",
        "export function main(): void {",
        "    const offset: uint32 = double(3);",
        "    forward(named);",
        "    launch(offset, at => { deviceOnly(double(at.index) + offset); });",
        "}",
    ].join("\n"));
    const result = await command(at, ["build"]);
    assert.equal(result.code, 0, result.errors);
    const output = await treeOf(join(at, "out/js"));
    for (const [name, contents] of Object.entries(output)) if (name.endsWith(".mjs")) assert.doesNotMatch(contents, /deviceOnly/);
    assert.deepEqual(await execute("out/js/start.mjs", [], at), { code: 0, output: "1\n6\n", errors: "" });
});

async function sourceProject(name, source) {
    const at = join(folder, name);
    await mkdir(join(at, "src"), { recursive: true });
    await writeFile(join(at, "tsonic.json"), '{ "main": "src/main.ts", "targets": ["js"] }');
    await writeFile(join(at, "src/main.ts"), source.join("\n"));
    return at;
}

test("deprecated declarations keep their name and parameter position and cannot end a comment", async () => {
    const at = await sourceProject("attributes", [
        'const note: string = "old */ name\\u2028second line";',
        'attr(deprecated("old type"), { x: deprecated("old field") });',
        "type Row = { x: int32 };",
        'attr(align(64), deprecated("old class"));',
        'attr({ value: deprecated(note), constructor: deprecated("old init"), get: [inline, deprecated(note)] });',
        "class Box {",
        "    value: int32;",
        "    constructor(x: int32) { this.value = x; }",
        "    get(): int32 { return this.value; }",
        "}",
        'attr(inline, deprecated(note), { i: deprecated("old input") });',
        "function sum(row: Row, i: int32): int32 { return row.x + i; }",
        "export function main(): void {",
        "    const row: Row = { x: new Box(7).get() };",
        '    if (sum(row, 5) !== 12) throw new Error("attributes changed the result");',
        "}",
    ]);
    const result = await command(at, ["build"]);
    assert.equal(result.code, 0, result.errors);
    const text = await readFile(join(at, "out/js/module0.mjs"), "utf8");
    const escaped = "old \\u002a/ name\\u2028second line";
    for (const [name, message] of [["Box", "old class"], ["Box.value", escaped], ["Row", "old type"], ["Row.x", "old field"]]) {
        assert.ok(text.includes("/** @name " + name + "\n * @deprecated " + message + " */"), text);
    }
    for (const [name, message] of [["constructor", "old init"], ["get", escaped], ["sum", escaped]]) {
        assert.ok(text.includes("/** @deprecated " + message + " */\nfunction " + name + "("), text);
    }
    assert.match(text, /function sum\(row, \/\*\* @deprecated old input \*\/ i\)/);
    assert.deepEqual(await execute("out/js/start.mjs", [], at), { code: 0, output: "", errors: "" });
});

test("JavaScript refuses a requested C symbol at its marker", async () => {
    const at = await sourceProject("cname", ['attr(cname("run_application"));', "export function main(): void {}"]);
    const result = await command(at, ["build"]);
    assert.notEqual(result.code, 0);
    assert.match(result.errors, /JS_ATTR/);
    assert.match(result.errors, /JavaScript does not support attribute cname/);
    assert.match(result.errors, /main\.ts:1:6/);
});

test("an acknowledged read leaves the next read checked and test mode checks both", async () => {
    const at = await sourceProject("bounds", [
        "function twice(values: int32[], i: uint32): int32 {",
        "    const a = unsafe(() => values[i]);",
        "    return a + values[i];",
        "}",
        "export function main(): void {",
        "    const input: int32[] = [7];",
        '    if (twice(input, 0) !== 14) throw new Error("bad read");',
        "}",
    ]);
    for (const [args, expected] of [[["build"], 1], [["build", "--test"], 2]]) {
        const result = await command(at, args);
        assert.equal(result.code, 0, result.errors);
        const text = await readFile(join(at, "out/js/module0.mjs"), "utf8");
        assert.equal(text.match(/throw bounds\("Index"/g)?.length, expected);
        assert.deepEqual(await execute("out/js/start.mjs", [], at), { code: 0, output: "", errors: "" });
    }
});

test("the compiler package supplies its own Location argument and keeps direct exports", async () => {
    const folder = await mkdtemp(resolve(".temp/index-"));
    const directory = join(folder, "compiler");
    await mkdir(directory);
    const row = { module: "module0.mjs", name: "create", parameters: [], result: "Direct" };
    const edit = { ...row, name: "edit", parameters: ["Location", "Direct"] };
    const entries = [row, edit];
    await writeFile(join(directory, row.module), `
        export function create() { return { count: 1 }; }
        export function edit(base, key, delta) {
            const value = base[key];
            base[key] = null;
            value.count += delta;
            return value.count;
        }
    `);
    await writeFile(join(directory, "manifest.json"), JSON.stringify({ exports: entries }));
    await writeFile(join(folder, "index.mjs"), compilerIndex(entries));
    const original = await import(join(directory, row.module));
    for (const api of [await import(join(folder, "index.mjs")), await loadCompiler(directory)]) {
        assert.equal(api.create, original.create);
        const value = api.create();
        assert.equal(api.edit(value, 2), 3);
        assert.equal(api.edit(value, 4), 7);
        assert.equal(value.count, 7);
    }
    for (const bad of [{ result: "Location" }, { parameters: ["Direct", "Location"] }, { parameters: ["Other"] }]) {
        assert.throws(() => compilerIndex([{ ...row, ...bad }]), /Unexpected compiler entry convention/);
    }
});

for (const kind of ["direct", "link into output", "link in output"]) test("check protects a native re-export input, " + kind, async () => {
    const at = join(folder, kind), output = join(at, "out/js"), src = join(at, "src/js");
    await mkdir(src, { recursive: true });
    await mkdir(output, { recursive: true });
    await writeFile(join(output, ".tsonic"), "js\ntsonic-js 0.3.0\n");
    await writeFile(join(at, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["js"], native: "{target}/{path}" }));
    await writeFile(join(at, "src/main.ts"), 'import { now } from "./bell"; export function main(): void { now(); }');
    await writeFile(join(at, "src/bell.ts"), "export declare function now(): float64;");
    await writeFile(join(at, "src/bell.rules.json"), JSON.stringify({
        now: { fails: false, reenters: false, thread: "any", requires: "nothing", inputs: [] },
    }));
    const inside = join(output, "essential.mjs"), outside = join(src, "part.mjs");
    const body = "export const now = () => 1;";
    await writeFile(kind === "link in output" ? outside : inside, body);
    if (kind === "link in output") await symlink(outside, inside);
    if (kind === "link into output") await symlink(inside, outside);
    const from = kind === "link into output" ? 'export { now } from "./part.mjs";' : 'export * from "../../out/js/essential.mjs";';
    await writeFile(join(src, "bell.mjs"), from);
    const result = await command(at, ["check"]);
    assert.equal(result.code, 1, result.errors + result.output);
    assert.match(result.errors, /FILE04/);
    assert.match(result.errors, /essential\.mjs/);
    assert.equal(await readFile(inside, "utf8"), body);
});
