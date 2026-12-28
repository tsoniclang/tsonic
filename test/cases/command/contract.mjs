import assert from "node:assert/strict";
import { cp, mkdir, readFile, readdir, symlink, truncate, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { casesOf, exercise } from "./cases.mjs";
import { treeOf } from "./tree.mjs";
import { checkDriver } from "./executor.mjs";

const contract = fileURLToPath(new URL("../../../command/contract", import.meta.url));
const faults = new URL("./faults.mjs", import.meta.url).href;

export async function write(root, files) {
    for (const [path, text] of Object.entries(files)) {
        await mkdir(dirname(join(root, path)), { recursive: true });
        await writeFile(join(root, path), text);
    }
}

const rules = name => JSON.stringify({ [name]: { fails: false, thread: "any", requires: "nothing", inputs: [{}] } });
const sources = {
    "tsonic.json": '{ "main": "src/main.ts", "targets": { "x": { "links": true } } }',
    "src/main.ts": 'import { half } from "./native";\nexport function main(): void { half(3.0); }\n',
    "src/native.ts": 'import { read } from "./supply.native"; export function half(value: float64): float64 { return value * float64(read()); }\n',
    "src/supply.native": "read\n", "mine/a.txt": "mine\n",
};

export async function checkContract(command, folder) {
    for (const file of (await readdir(contract)).filter(name => name.endsWith(".txt")).sort()) {
        const cases = casesOf(await readFile(join(contract, file), "utf8"));
        test("the cases of " + file, { concurrency: 6 }, async context => {
            await Promise.all(cases.map((row, number) => context.test(row.title, () =>
                exercise(command, row, join(folder, file + "-" + number)))));
        });
    }
    test("usage is on output for help and on the error stream for wrong words", async () => {
        const cwd = join(folder, "usage");
        await mkdir(cwd);
        const help = await command(cwd, ["--help"]);
        assert.equal(help.code, 0);
        assert.equal(help.errors, "");
        assert.match(help.output, /^Usage: tsonic-x new   \[--library NAME\]\n/);
        for (const words of [[], ["--help", "build"], ["new", "--library"], ["check", "--library", "a"]]) {
            assert.deepEqual(await command(cwd, words), { code: 2, output: "", errors: help.output }, words.join(" "));
        }
        assert.deepEqual(await readdir(cwd), []);
    });
    failureProvider(command, folder);
    archives(command, folder);
    report(command, folder);
    interruptions(command, folder);
    checks(command, folder);
    reservations(command, folder);
    limits(command, folder);
}

function failureProvider(command, folder) {
    test("new maps editor imports through direct installed libraries of the selected target", async () => {
        const at = join(folder, "editor-libraries");
        const settings = (name, targets = ["x"]) => JSON.stringify({ name, targets });
        await write(at, {
            installed: "one@1 ext/first\ntwo@2 ext/second\nother@1 ext/other\nclash@1 ext/a\nclash@2 ext/b\n",
            "ext/first/tsonic.json": settings("acme:"),
            "ext/second/tsonic.json": settings("words", ["x", "y"]),
            "ext/other/tsonic.json": settings("acme:", ["y"]),
            "ext/a/tsonic.json": settings("duplicate:"),
            "ext/b/tsonic.json": settings("duplicate:"),
        });
        const result = await command(at, ["new"]);
        assert.equal(result.code, 0, result.errors);
        const options = JSON.parse(await readFile(join(at, "tsconfig.json"), "utf8")).compilerOptions;
        assert.deepEqual(options.paths, {
            "acme:*": ["./ext/first/types/*", "./ext/first/src/*"],
            words: ["./ext/second/types/index.d.ts", "./ext/second/src/index.ts"],
            "words/*": ["./ext/second/types/*", "./ext/second/src/*"],
            "*": ["./node_modules/*/types/index.d.ts", "./node_modules/*/src/index.ts"],
        });
    });

    test("common public forms reject a native type even when both files agree", async () => {
        const source = 'import type { NativeThing } from "lib:math";\nexport function echo(x: NativeThing): NativeThing { return x; }\n';
        const settings = { name: "acme", targets: ["x", "y"] };
        async function run(name, files, reject) {
            const at = join(folder, "common-public-" + name);
            await write(at, { "tsonic.json": JSON.stringify(settings), ...files });
            const result = await command(at, ["check"]);
            assert.equal(result.code, reject ? 1 : 0, name + " " + result.errors);
            if (reject) assert.match(result.errors, /LINK08/, name);
        }
        const common = { "src/index.ts": source };
        const own = { "src/index.x.ts": source };
        await run("common", common, true);
        await run("both", { ...common, ...own }, true);
        await run("own", own, false);
        await run("one", { ...common, ...own, "tsonic.json": JSON.stringify({ ...settings, targets: ["x"] }) }, false);
        const hidden = { "tsonic.json": JSON.stringify({ ...settings, internal: ["hidden"] }), "src/hidden.ts": source };
        await run("private", { ...hidden, "src/index.ts": 'import { echo } from "./hidden"; export function work(): void {}' }, false);
        await run("forwarded", { ...hidden, "src/index.ts": 'export { echo } from "./hidden";' }, true);
        await run("installed", {
            "tsonic.json": JSON.stringify({ main: "src/main.ts", targets: ["x"] }),
            installed: "words@1 packages/words\n",
            "src/main.ts": 'import { echo } from "acme"; export function main(): void {}',
            "packages/words/tsonic.json": JSON.stringify(settings),
            "packages/words/src/index.ts": source,
        }, true);
    });

    test("foreign operations accept no module pair in place of an archive", async () => {
        const at = join(folder, "platform-function");
        await write(at, {
            "tsonic.json": JSON.stringify({ main: "src/main.ts", targets: ["x"] }),
            "src/main.ts": sources["src/main.ts"].replace("./native", "./functions"),
            "src/functions.ts": "export declare function half(value: float64): float64;"
        });
        const run = async foreign => {
            const half = { ...JSON.parse(rules("half")).half, foreign };
            await write(at, { "src/functions.rules.json": JSON.stringify({ half }) });
            return command(at, ["check"]);
        };
        const pair = { module: "std.math", name: "sqrt" };
        for (const bad of [pair, { module: "std.math" }, { name: "sqrt" }, { ...pair, symbol: "sym", archive: "a" },
            { ...pair, module: "" }, { ...pair, name: 3 }, { ...pair, extra: "bad" }]) {
            const result = await run(bad);
            assert.notEqual(result.code, 0, JSON.stringify(bad));
            assert.match(result.errors, /functions\.rules\.json/);
        }
    });
    test("explicit native sources use the active importer, canonical file and owning package", async () => {
        const at = join(folder, "native-imports");
        const config = (x = {}) => JSON.stringify({ main: "src/main.ts", targets: { x } });
        const check = async (files, reason = null) => {
            await write(at, files);
            const result = await command(at, ["check"]);
            assert.equal(result.code, reason === null ? 0 : 1, result.errors);
            if (reason !== null) assert.match(result.errors, reason);
        };
        const main = path => `import { first } from "${path}"; export function main(): void { first(); }`;
        await check({
            "tsonic.json": config(),
            "src/main.ts": `import { first as a } from "./one/values.native";
                import { first as b } from "./two/../one/values.native";
                import { value } from "./two/api";
                export function main(): void { a(); b(); value(); }`,
            "src/one/values.native": "first",
            "src/two/values.native": "second",
            "src/two/api.ts": 'export { second as value } from "./values.native";',
        });
        await check({ "src/main.ts": main("./missing.native") }, /LINK07.*missing.native/);
        await check({ "src/main.ts": main("../beyond.native"), "beyond.native": "first" }, /LINK01/);
        await symlink(join(at, "beyond.native"), join(at, "src/outside.native"));
        await check({ "src/main.ts": main("./outside.native") }, /leaves the source folder/);
        await check({ "tsonic.json": config({ system: "linux" }),
            "src/main.ts": 'import { first } from "./unneeded.native"; export function main(): void {}' });
        await check({ "tsonic.json": config({ suffix: ".js" }), "src/main.ts": main("./a.js"),
            "src/a.ts": "export function first(): int32 { return 1; }" });
        await check({ "src/a.js": "first" }, /LINK02.*a\.js.*a\.ts/);
        await check({ "src/main.ts": main("./a") });
        await check({ "src/main.ts": main("./local.js"), "src/local.js": "first",
            "src/local.d.ts": "export function first(): number;" });
        await check({ "tsonic.json": JSON.stringify({ targets: { x: { suffix: ".js" } } }),
            "src/two/api.ts": "export function value(): int32 { return 1; }" });
    });

    test("an imported native symlink and its destination are both protected when replacing output", async () => {
        for (const linkInside of [true, false]) {
            const at = join(folder, linkInside ? "link-inside" : "file-inside");
            const inside = "out/x/values.native", outside = "values.native";
            const [link, file] = linkInside ? [inside, outside] : [outside, inside];
            await write(at, {
                "tsonic.json": JSON.stringify({ main: "main.ts", source: ".", targets: ["x"] }),
                "main.ts": `import { first } from "./${link}"; export function main(): void { first(); }`,
                "out/x/.tsonic": "x\ntsonic-x 0.9.0\n",
                [file]: "first",
            });
            await symlink(join(at, file), join(at, link));
            for (const action of ["check", "build"]) {
                const result = await command(at, [action]);
                assert.equal(result.code, 1, result.errors);
                assert.match(result.errors, /FILE04.*out\/x\/values\.native/);
                assert.equal(await readFile(join(at, link), "utf8"), "first");
            }
        }
    });

    test("a private failure factory supplies checked kinds from the selected installation", async () => {
        const at = join(folder, "failure-provider");
        const first = "node_modules/compiler", second = first + "/node_modules/diagnostics";
        const provider = { module: "reports:errors", factory: "create" };
        const manifest = (failure, version = "1.0.0", broker, executor, events) => JSON.stringify({
            name: "compiler", dependencies: { diagnostics: version },
            tsonic: { target: "x", runtime: { package: "diagnostics", failure, broker, executor, events } }
        });
        const source = `
            export class Missing implements ImplicitlyCopyable {}
            export class Taken implements ImplicitlyCopyable {}
            export class Detail implements ImplicitlyCopyable {
                readonly kind: Taken | Missing;
                readonly nativeCode: int32 | string | null;
                constructor(k: Taken | Missing, c: int32 | string | null) { this.kind = k; this.nativeCode = c; }
            }
            export class Report {
                readonly text: string;
                readonly place: string;
                offered: boolean;
                readonly detail: Detail | null;
                constructor(t: string, p: string, d: Detail | null) {
                    this.text = t; this.place = p; this.offered = false; this.detail = d;
                }
            }
            export function create(t: string, p: string, d: Detail | null): Report { return new Report(t, p, d); }
            export function other(): int32 { return 0; }
        `;
        await write(at, {
            "src/main.ts": "export function main(): void {}",
            "tsonic.json": JSON.stringify({ main: "src/main.ts", targets: { x: { runtime: "compiler" } } }),
            [first + "/package.json"]: manifest(provider),
            [second + "/package.json"]: JSON.stringify({ name: "diagnostics", version: "1.0.0" }),
            [second + "/tsonic.json"]: JSON.stringify({ name: "reports:", targets: ["x"] }),
            [second + "/src/errors.ts"]: source,
        });
        const built = await command(at, ["build"]);
        assert.equal(built.code, 0, built.errors);
        const kinds = await readFile(join(at, "out/x/kinds.txt"), "utf8");
        // The checked union order differs from the order written in the field.
        assert.equal(kinds, "Missing,Taken");
        for (const wrong of [manifest({ ...provider, factory: "other" }), manifest({ ...provider, factory: "none" }),
            manifest(provider, "1.0.1"), manifest({ ...provider, module: "other:errors" })]) {
            await write(at, { [first + "/package.json"]: wrong });
            const result = await command(at, ["check"]);
            assert.equal(result.code, 1, result.errors);
            assert.match(result.errors, /FILE05/);
        }
        await write(at, { [first + "/package.json"]: manifest(provider) });
        for (const wrong of [source.replace("readonly place", "place"), source.replace("offered: boolean", "readonly offered: boolean"),
            source.replaceAll("int32 | string | null", "int32 | null"), source.replace("return new Report", 'if (t === "") throw new Error(p); return new Report')]) {
            await write(at, { [second + "/src/errors.ts"]: wrong });
            const result = await command(at, ["check"]);
            assert.equal(result.code, 1, result.errors);
            assert.match(result.errors, /FILE05/);
        }
        const broker = { module: "reports:park", readyWhile: "readyWhile", handle: "make", wake: "notify",
            wait: "park", cancel: "retire", shutdown: "end", idle: "elapsed" };
        const reader = {
            runtime: "failure.detail", fails: false, reenters: false, thread: "any", requires: "nothing", inputs: [{ escapes: "no" }]
        };
        const operations = `
            import type { Detail } from "./errors";
            export declare function inspect(error: Error): Detail | null;
            export function detailOf(error: Error): void { const detail = inspect(error); }
            export class State implements Copyable {
                private readonly value: Shared<int32>;
                constructor() { this.value = new Shared<int32>(0); }
            }
            export class Port implements ImplicitlyCopyable { constructor() {} }
            export class Other implements ImplicitlyCopyable {}
            async function turn(): Task<void> {}
            export function readyWhile(p: Port, writing: boolean, referenced: owned<() => boolean>): Task<void> { return turn(); }
            export function ready(p: Port, writing: boolean): Task<void> { return readyWhile(p, writing, (): boolean => true); }
            export function make(): State { return new State(); }
            export function park(ms: int32, depth: uint32): boolean { return true; }
            export function notify(s: State): void {}
            export function retire(p: Port): void {}
            export function end(): void {}
            export function elapsed(): int64 { return 0; }
        `;
        const file = first + "/package.json", park = second + "/src/park.ts";
        const settings = { main: "src/main.ts", targets: { x: { runtime: "compiler", broker: "compiler" } } };
        await write(at, {
            [second + "/src/errors.ts"]: source,
            [file]: manifest(provider, undefined, { ...broker, module: "not:requested" })
        });
        const ordinary = await command(at, ["check"]);
        assert.equal(ordinary.code, 0, ordinary.errors);
        const events = { module: "reports:events", eventOwner: "access", offer: "dispatch" };
        const access = "export class Owner implements Copyable {} export function access(): Owner { return new Owner(); } ";
        const implementation = "export function dispatch(error: owned<Error>, task: boolean): void { if (task) throw move(error); }";
        const dispatch = second + "/src/events.ts";
        await write(at, {
            "tsonic.json": JSON.stringify({ main: "src/main.ts", targets: { x: { events: "compiler" } } }),
            [file]: manifest(provider, undefined, undefined, undefined, events),
            [dispatch]: access + implementation
        });
        const candidate = await command(at, ["build"]);
        assert.equal(candidate.code, 0, candidate.errors);
        assert.equal(await readFile(join(at, "out/x/events.txt"), "utf8"), "selected");
        assert.equal(await readFile(join(at, "out/x/package.txt"), "utf8"), join(at, second));
        for (const invalid of ["", "export function access(): int32 { return 0; } ",
            access.replace("access()", "access(x: boolean)")]) {
            await write(at, { [dispatch]: invalid + implementation });
            const refused = await command(at, ["check"]);
            assert.notEqual(refused.code, 0);
            assert.match(refused.errors, /FILE05/, refused.errors);
        }
        for (const wrong of [
            "export function dispatch(error: Error, task: boolean): void {}",
            "export function dispatch(error: owned<Error>, task: int32): void {}",
            "export function dispatch(error: owned<Error>, task: boolean): boolean { return true; }",
            "export async function dispatch(error: owned<Error>, task: boolean): Task<void> {}",
            "export function other(): void {}"
        ]) {
            await write(at, { [dispatch]: access + wrong });
            const refused = await command(at, ["check"]);
            assert.notEqual(refused.code, 0, wrong);
            assert.match(refused.errors, /FILE05/, refused.errors);
        }
        await write(at, {
            "tsonic.json": JSON.stringify(settings),
            [file]: manifest(provider, undefined, broker),
            [second + "/src/park.rules.json"]: JSON.stringify({ inspect: reader }),
            [park]: operations,
        });
        const executor = await command(at, ["build"]);
        assert.equal(executor.code, 0, executor.errors);
        assert.equal(await readFile(join(at, "out/x/broker.txt"), "utf8"), "selected");
        // Both importers see the same installed package.
        await write(at, {
            installed: "diagnostics@1 " + second + "\n",
            [first + "/installed"]: "diagnostics@1 node_modules/diagnostics\n",
        });
        await checkDriver(at, command, write, settings, {
            file, second, manifest: names => manifest(provider, undefined, broker, names),
        });
        // The application never calls the shorter wrapper.
        await write(at, {
            "src/main.ts": `import { readyWhile, Port } from "reports:park";
                export function main(): Task<void> { return readyWhile(new Port(), false, (): boolean => false); }`,
        });
        const direct = await command(at, ["build"]);
        assert.equal(direct.code, 0, direct.errors);
        assert.equal(await readFile(join(at, "out/x/broker.txt"), "utf8"), "reached");
        await write(at, { "src/main.ts": "export function main(): void {}" });
        for (const invalid of [undefined, { ...broker, readyWhile: "ready" }, { ...broker, wake: "end" }, { ...broker, wait: "absent" },
            { ...broker, module: "other:park" }, { ...broker, shutdown: "" }, { ...broker, idle: "" }, { ...broker, idle: "ready" }]) {
            await write(at, { [file]: manifest(provider, undefined, invalid) });
            const result = await command(at, ["check"]);
            assert.equal(result.code, 1, result.errors);
            assert.match(result.errors, /FILE05/);
        }
        await write(at, { [file]: manifest(provider, undefined, broker) });
        for (const invalid of [
            operations.replace("ms: int32", "ms: uint32"),
            operations.replace("depth: uint32", "depth: int32"),
            operations.replaceAll("writing: boolean", "writing: int32"),
            operations.replace("referenced: owned<() => boolean>", "referenced: () => boolean"),
            operations.replace("referenced: owned<() => boolean>", "referenced: owned<() => int32>")
                .replace("(): boolean => true", "(): int32 => 1"),
            operations.replace("referenced: owned<() => boolean>", "referenced: owned<(n: int32) => boolean>")
                .replace("(): boolean => true", "(n: int32): boolean => true"),
            operations.replace("notify(s: State)", "notify(s: owned<State>)"),
            operations.replace("notify(s: State)", "notify(s: Other)"),
            operations.replace("retire(p: Port)", "retire(p: Other)"),
            operations.replace("Port implements ImplicitlyCopyable", "Port implements Copyable"),
            operations.replace("Detail | null", "State | null"),
            operations.replace("export function end(): void {}", "export function end(): boolean { return false; }"),
            operations.replace("export function readyWhile", "export async function readyWhile").replace("return turn();", "await turn();"),
        ]) {
            await write(at, { [park]: invalid });
            const result = await command(at, ["check"]);
            assert.equal(result.code, 1, result.errors || invalid);
            assert.match(result.errors, /FILE05/);
        }
    });
}

// Small, independent object fixtures let every host exercise both requested machines.
function elfObject() {
    const bytes = Buffer.alloc(384);
    bytes.set([127, 69, 76, 70, 2, 1, 1]);
    bytes.writeUInt16LE(1, 16);
    bytes.writeUInt16LE(62, 18);
    bytes.writeUInt32LE(1, 20);
    bytes.writeUInt32LE(64, 40);
    bytes.writeUInt16LE(64, 52);
    bytes.writeUInt16LE(64, 58);
    bytes.writeUInt16LE(4, 60);
    const section = (start, type, at, size) => {
        bytes.writeUInt32LE(type, start + 4);
        bytes.writeUInt32LE(at, start + 24);
        bytes.writeUInt32LE(size, start + 32);
    };
    section(128, 1, 320, 1);
    bytes.writeUInt32LE(6, 136);
    bytes[320] = 0xc3;
    section(192, 3, 321, 7);
    bytes.write("fill", 322);
    section(256, 2, 336, 48);
    bytes.writeUInt32LE(2, 296);
    bytes.writeUInt32LE(24, 312);
    bytes.writeUInt32LE(1, 360);
    bytes[364] = 0x12;
    bytes[366] = 1;
    return bytes;
}

function machObject() {
    const bytes = Buffer.alloc(248);
    for (const [at, word] of [[0, 0xfeedfacf], [4, 0x0100000c], [12, 1], [16, 2], [20, 176],
        [32, 25], [36, 152], [96, 1], [144, 4], [152, 208], [168, 0x80000400],
        [184, 2], [188, 24], [192, 216], [196, 1], [200, 232], [204, 16], [208, 0xd65f03c0],
        [216, 1], [220, 0x10f]]) bytes.writeUInt32LE(word, at);
    bytes.write("_fill", 233);
    return bytes;
}

function archive(...objects) {
    const parts = [Buffer.from("!<arch>\n")];
    for (const object of objects) {
        const name = "entry.o/".padEnd(48);
        parts.push(Buffer.from(name + String(object.length).padEnd(10) + "`\n"), object);
        if (object.length % 2) parts.push(Buffer.from("\n"));
    }
    return Buffer.concat(parts);
}

function archives(command, folder) {
    test("the handbook binds the documented archive and system query through an installed package", async () => {
        const page = await readFile(join(contract, "../../docs/handbook/modules/platform-bindings.md"), "utf8");
        const blocks = kind => [...page.matchAll(new RegExp("^```" + kind + "\\n([^]*?)^```", "gm"))].map(m => m[1]);
        const [declaration, caller, query] = blocks("ts sketch");
        const [rules, settings, system] = blocks("json").map(text => JSON.parse(text));
        assert.deepEqual(settings.targets, ["rust", "csharp", "mojo"]);
        const at = join(folder, "book-bindings");
        await write(at, {
            "tsonic.json": JSON.stringify({ main: "src/main.ts", targets: ["x"] }),
            installed: "device@1 packages/device\n",
            "src/main.ts": caller,
            "packages/device/tsonic.json": JSON.stringify({ ...settings, targets: ["x"] }),
            "packages/device/src/buffer.ts": declaration,
            "packages/device/src/buffer.rules.json": JSON.stringify(rules),
            "packages/device/src/system.ts": query,
            "packages/device/src/system.rules.json": JSON.stringify(system),
        });
        const check = async source => {
            await write(at, { "src/main.ts": source });
            const result = await command(at, ["check"]);
            assert.equal(result.code, 0, result.errors);
        };
        await check(caller);
        await check('import { linux } from "device/system"; export function main(): void { if (linux()) { return; } }');
    });

    test("selected archives check machine, package, definitions and shared real files", async () => {
        const at = join(folder, "archives");
        const inputs = {
            lib: { linux: "a.a", macos: "mac.a" }, alias: { linux: "local.a" },
            other: { linux: "b.a" }, escaped: { linux: "away.a" }, unused: { linux: "absent.a" }
        };
        const linux = archive(elfObject());
        await write(at, { "src/main.ts": "export function main(): void {}", "a.a": linux,
            "mac.a": archive(machObject()), "b.a": linux });
        await write(folder, { "outside.a": linux });
        await symlink("a.a", join(at, "local.a"));
        await symlink("../outside.a", join(at, "away.a"));
        const request = async (names, valid) => {
            const settings = { main: "src/main.ts", targets: { x: { archives: names } }, archives: inputs };
            await write(at, { "tsonic.json": JSON.stringify(settings) });
            const result = await command(at, ["check"]);
            assert.equal(result.code, valid ? 0 : 1, names.join(", ") + result.errors);
            if (!valid) assert.match(result.errors, /FILE06/);
        };
        const first = "project lib linux fill";
        await request([first, first, "project alias linux fill", "project lib macos fill"], true);
        for (const name of ["project lib linux missing", "project escaped linux fill", "project unused linux fill",
            "other lib linux fill", "project other linux fill", "project lib unknown fill"]) await request([first, name], false);
        const changed = (at, value) => {
            const bytes = elfObject();
            bytes[at] = value;
            return archive(bytes);
        };
        for (const bad of [changed(18, 183), changed(366, 0), changed(364, 0x11), changed(365, 2),
            changed(136, 2), changed(47, 1), archive(elfObject(), elfObject()), archive(machObject()),
            Buffer.from("!<thin>\n"), linux.subarray(0, -1)]) {
            await write(at, { "a.a": bad });
            await request([first], false);
        }
    });
}

function report(command, folder) {
    test("an edited build resolves an input named by the target and the module once", async () => {
        const at = join(folder, "one-input");
        await write(at, {
            ...sources,
            "tsonic.json": sources["tsonic.json"].replace('"links": true', '"reads": "src/native.ts"'),
            "count.mjs": `import fs from "node:fs";
                import { syncBuiltinESMExports } from "node:module";
                const real = fs.realpathSync;
                let count = 0;
                fs.realpathSync = Object.assign((path, ...args) => {
                    if (String(path).endsWith("/src/native.ts")) count += 1;
                    return real(path, ...args);
                }, real);
                syncBuiltinESMExports();
                process.on("exit", () => console.log(count + " resolutions"));`,
        });
        const first = await command(at, ["build"]);
        assert.equal(first.code, 0, first.errors);
        await write(at, { "src/main.ts": sources["src/main.ts"].replace("3.0", "4.0") });
        const next = await command(at, ["build"], { before: ["--import", pathToFileURL(join(at, "count.mjs")).href] });
        assert.equal(next.code, 0, next.errors);
        assert.match(next.output, /\n1 resolutions\n$/);
    });
    test("a report reads a source once, also if the way to a limit names it hundreds of times", async () => {
        const at = join(folder, "reads");
        await write(at, {
            "tsonic.json": sources["tsonic.json"].replace("true", "false"),
            "src/main.ts": "function even(value: uint32): boolean { return value === 0 ? true : odd(value - 1); }\nfunction odd(value: uint32): boolean { return value === 0 ? false : even(value - 1); }\nconst all = even(5000);\nexport function main(): void { if (all) return; }\n",
            "count.mjs": `import fs from "node:fs";
                import { syncBuiltinESMExports } from "node:module";
                const read = fs.readFileSync;
                let count = 0;
                fs.readFileSync = (path, ...inputs) => { if (String(path).endsWith("main.ts")) count += 1; return read(path, ...inputs); };
                syncBuiltinESMExports();
                process.on("exit", () => console.log(count + " reads"));`,
        });
        const { code, output: out, errors: error } = await command(at, ["check"], { before: ["--import", pathToFileURL(join(at, "count.mjs")).href] });
        assert.equal(code, 1);
        assert.ok(error.split("\n").length > 200, error);
        // One for the check and one for the report.
        assert.equal(out, "2 reads\n");
    });
}

// A remaining .new or .old belongs to the user until inspected. A retry must leave it alone.
async function recovery(command, cwd, made, blocked) {
    const before = await treeOf(cwd);
    const retry = await command(cwd, ["build"]);
    if (blocked) {
        assert.equal(retry.code, 1, retry.errors);
        assert.match(retry.errors, /x\.new|x\.old/);
        assert.deepEqual(await treeOf(cwd), before);
    } else {
        assert.equal(retry.code, 0, retry.errors);
        assert.deepEqual(await treeOf(join(cwd, "out/x")), made);
    }
}

function interruptions(command, folder) {
    test("a failure at any step loses neither a source nor the last complete output", { concurrency: 4 }, async context => {
        const start = join(folder, "faults");
        await write(join(start, "fresh"), sources);
        const user = await treeOf(join(start, "fresh"));
        await cp(join(start, "fresh"), join(start, "older"), { recursive: true });
        await write(join(start, "older/out/x"), { ".tsonic": "x\ntsonic-x 0.9.0\n", "deep/old.txt": "old\n" });
        await symlink("../../mine", join(start, "older/out/x/mine"));
        await cp(join(start, "fresh"), join(start, "done"), { recursive: true });
        assert.equal((await command(join(start, "done"), ["build"])).code, 0);
        const old = await treeOf(join(start, "older/out/x")), made = await treeOf(join(start, "done/out/x"));
        assert.equal(made["native/project"], "link ../../../src");

        const attempt = async (from, mode, at) => {
            const cwd = join(start, `${from}-${mode}-${at}`);
            await cp(join(start, from), cwd, { recursive: true, verbatimSymlinks: true });
            const env = { ...process.env, FAULT_AT: String(at), FAULT_MODE: mode };
            const { code, output: out, errors: error } = await command(cwd, ["build"], { before: ["--import", faults], env });
            const [now, left, part] = await Promise.all(["x", "x.old", "x.new"].map(name => treeOf(join(cwd, "out", name))));
            const before = from === "older" ? old : null, about = JSON.stringify({ from, mode, at, code, out, error });
            const all = Object.entries(await treeOf(cwd)).filter(([path]) => !path.startsWith("out/"));
            assert.deepEqual(Object.fromEntries(all), user, about);
            assert.ok([0, 3, 99].includes(code), about);
            const kept = isDeepStrictEqual(now, before), complete = isDeepStrictEqual(now, made);
            if (!kept && !complete) {
                // Only the way back can leave this, and then the older output is complete beside it.
                assert.equal(now, null, about);
                assert.deepEqual(left, old, about);
                if (code !== 99) assert.match(error, /It is complete in out\/x\.old\./, about);
            }
            if (code === 0) assert.ok(complete && left === null && part === null, about);
            if (code === 3) {
                assert.match(error, /fault in/, about);
                assert.equal(/out\/x is unchanged/.test(error), kept && (from === "older" || !/could not be moved/.test(error)), about);
                assert.equal(/The new output is complete/.test(error), complete, about);
                if (part !== null) assert.match(error, /out\/x\.new could not be removed/, about);
            }
            if (code !== 0) await recovery(command, cwd, made, left !== null || part !== null);
            return code !== 0;
        };
        await Promise.all(["fresh", "older"].flatMap(from => ["one", "on", "renames", "stop"].map(mode => context.test(from + " " + mode, async () => {
            let at = 1;
            while (await attempt(from, mode, at)) at += 1;
            assert.ok(at > 8, "only " + at + " steps");
        }))));
    });
}

function checks(command, folder) {
    test("a path changes during a build and the command checks it again", async context => {
        const old = { "out/x/.tsonic": "x\ntsonic-x 0.9.0\n", "out/x/deep/old.txt": "old\n" };
        const expected = join(folder, "completed");
        await write(expected, sources);
        assert.equal((await command(expected, ["build"])).code, 0);
        const made = await treeOf(join(expected, "out/x"));
        for (const [mode, message] of [
            ["collision", /modules\.txt is the same file/],
            ["link", /The link native\/project does not lead to/],
            ["old", /x\.old is there/],
            ["marker", /is not the output of a build for x any more/],
            ["unreadable", /fault reading the marker/],
        ]) await context.test(mode, async () => {
            const cwd = join(folder, "during-" + mode);
            await write(cwd, { ...sources, ...old });
            const before = await treeOf(cwd);
            const env = { ...process.env, FAULT_MODE: mode };
            const result = await command(cwd, ["build"], { before: ["--import", faults], env });
            assert.equal(result.code, 3, result.errors);
            assert.match(result.errors, message);
            assert.match(result.errors, /out\/x is unchanged/);
            if (mode === "old") before["out/x.old"] = "mine\n";
            if (mode === "marker") before["out/x/.tsonic"] = "x\ntsonic-x 0.9.bad\n";
            assert.deepEqual(await treeOf(cwd), before);
            if (mode === "marker") {
                assert.equal((await command(cwd, ["build"])).code, 1);
                assert.deepEqual(await treeOf(cwd), before);
            } else await recovery(command, cwd, made, mode === "old");
        });
    });

    test("check changes no file, and finds what build finds about the place of the output", async () => {
        const cwd = join(folder, "dry");
        await write(cwd, sources);
        // With this every call that changes a file fails.
        const env = { ...process.env, FAULT_AT: "1", FAULT_MODE: "on" }, options = { before: ["--import", faults], env };
        assert.deepEqual(await command(cwd, ["check"], options), { code: 0, output: "Checked 2 modules\n", errors: "" });
        await write(cwd, { "out/x/mine.txt": "mine\n" });
        const before = await treeOf(cwd);
        const found = await command(cwd, ["check"], options);
        assert.deepEqual(await treeOf(cwd), before);
        assert.equal(found.code, 1);
        assert.deepEqual(await command(cwd, ["build"]), found);
        assert.deepEqual(await treeOf(cwd), before);
    });
}

function reservations(command, folder) {
    test("a build owns its new folder before inspecting the destination and releases it on error", async () => {
        const cwd = join(folder, "reserve");
        await write(cwd, sources);
        assert.equal((await command(cwd, ["build"])).code, 0);
        const before = await treeOf(cwd);
        const run = mode => command(cwd, ["build"], { before: ["--import", faults], env: { ...process.env, FAULT_MODE: mode } });
        const failure = await run("inspect");
        assert.equal(failure.code, 3, failure.errors);
        assert.match(failure.errors, /fault inspecting the destination/);
        assert.deepEqual(await treeOf(cwd), before);
        const built = await run("claim");
        assert.equal(built.code, 0, built.errors);
        assert.deepEqual(await treeOf(cwd), before);
    });

    test("of builds at the same time each one is complete or changes nothing", async () => {
        const cwd = join(folder, "same");
        await write(cwd, sources);
        assert.equal((await command(cwd, ["build"])).code, 0);
        const expected = await treeOf(cwd);
        const results = await Promise.all(Array.from({ length: 6 }, () => command(cwd, ["build"])));
        for (const { code, errors } of results) {
            if (code === 0) continue;
            if (code === 1) assert.match(errors, /^out\/x FILE04 out\/x\.(new|old) is there\./);
            else {
                // A competing build can finish between the failed mkdir and the check for its folder.
                assert.equal(code, 3, errors);
                assert.match(errors, /\bEEXIST\b.*\bout[/\\]x\.new\b/);
            }
        }
        assert.deepEqual(await treeOf(cwd), expected);
    });
}

function limits(command, folder) {
    test("a file of settings has limits", { concurrency: 4 }, async context => {
        const head = '{ "main": "src/main.ts", "targets": { "x": {}, "y": { "deep": ', tail = " } } }";
        // The object of the file, that of the targets and that of y are three levels.
        const nested = levels => head + "[".repeat(levels - 3) + "]".repeat(levels - 3) + tail;
        const sized = size => (head + "1" + tail).padEnd(size, " ");
        const rows = [["64 levels", nested(64), ""], ["65 levels", nested(65), /SET01/],
            ["first character of escape", '{"x":"\\', /^tsonic\.json:1:7 SET01 This escape is not known\.\n$/],
            ["end of a character number", '{"x":"\\u03', /^tsonic\.json:1:7 SET01 This is the number of no character\.\n$/],
            ["1 MiB", sized(1_048_576), ""],
            ["one byte more", sized(1_048_577), /^tsonic\.json SET01 A file of settings has at most 1 MiB\.\n$/],
            ["no UTF-8", Buffer.concat([Buffer.from(head + '"'), Buffer.from([0xff]), Buffer.from('"' + tail)]), /^tsonic\.json SET01 The file is no text in UTF-8\.\n$/]];
        await Promise.all(rows.map(([title, text, wanted], number) => context.test(title, async () => {
            const cwd = join(folder, "limits-" + number);
            await write(cwd, { "tsonic.json": text, "src/main.ts": "export function main(): void {}\n" });
            const { code, errors: error } = await command(cwd, ["check"]);
            if (wanted === "") assert.deepEqual({ code, error }, { code: 0, error: "" });
            else {
                assert.equal(code, 1);
                assert.match(error, wanted);
            }
        })));
    });

    test("all sources together have at most 64 MiB", async () => {
        const cwd = join(folder, "most"), main = 'import { a } from "./a";\nexport function main(): void { a(); }\n';
        await write(cwd, { "tsonic.json": '{ "main": "src/main.ts", "targets": ["x"] }', "src/main.ts": main, "src/a.ts": "" });
        // One byte more than what the other source has left. The file has a hole, and the command does not read it.
        await truncate(join(cwd, "src/a.ts"), 64 * 1024 * 1024 - main.length + 1);
        const { code, errors: error } = await command(cwd, ["check"]);
        assert.deepEqual({ code, error }, { code: 1, error: "src/a.ts FILE03 With this file the sources have more than 64 MiB.\n" });
    });
}
