import { inlineDeclarations } from "../../../../../shared/test/program/build.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import * as api from "@tsonic/javascript";
import { accepted, collect, emitted, position, prepared, write } from "../../../../build/project.mjs";
import { built } from "../../../support/packages.mjs";
import { exercise, sandbox } from "../../../support/project.mjs";
import { lent, quiet } from "../../../support/foreign.mjs";
import { Carrier } from "../../../reader/carry.mjs";
import { fields, folder, host, installed, members, needed, packages, wanted } from "../../../reader/projects.mjs";

const settle = async task => {
    try {
        return { ok: true, value: await task };
    } catch (reason) {
        return { ok: false, value: reason instanceof Error ? reason : new Error(String(reason)) };
    }
};

test("the links of packages do on Node what a direct call does", async context => {
    const at = installed(context),
        answer = wanted(at, packages, fields);
    const load = name => import(pathToFileURL(createRequire(join(at, "main.js")).resolve(name)).href),
        carrier = new Carrier(answer, load);
    const texts = (text, ...inputs) => carrier.call("index.d.ts", text, inputs);
    const make = "export declare function ";
    // A live export is read each time.
    assert.equal(await texts(make + "count(): float64;"), 0);
    await texts(make + "increase(by: float64): void;", 3);
    assert.equal(await texts(make + "count(): float64;"), 3);
    assert.equal(await texts(make + "version(): string;"), "2.1.0");
    // The callback, optional result and task stay in the same module.
    assert.deepEqual(
        await texts(
            make + "map(list: Slice<string>, call: owned<(item: string, index: float64) => string>): string[];",
            ["a", "b"],
            (item, index) => item + index,
        ),
        ["a0", "b1"],
    );
    assert.equal(await texts(make + "longest(list: Slice<string>): string | null;", ["a", "bcd", "ef"]), "bcd");
    assert.equal(await texts(make + "longest(list: Slice<string>): string | null;", []), null);
    assert.deepEqual(
        await settle(texts(make + "later(milliseconds: float64, value: string): Task<string>;", 1, "ok")),
        { ok: true, value: "ok" },
    );
    const failed = await settle(texts(make + "failing(value: string): Task<string>;", "bad"));
    assert.deepEqual([failed.ok, failed.value.message], [false, "bad"]);
    assert.deepEqual(
        await settle(
            texts(make + "sum(bytes: Slice<uint8>): Task<float64>;", { data: new Uint8Array([1, 2, 3, 9]), count: 3 }),
        ),
        { ok: true, value: 6 },
    );
    const tokens = await texts(make + "split(text: string): Token_Object[];", "hi there");
    assert.equal(await texts("Token_Object.text(): string;", tokens[0]), "hi");
    assert.equal(
        await texts(
            make + "show(token: Token, settings: Settings): string;",
            { kind: "word", text: "hi", at: null },
            { upper: true, limit: null },
        ),
        "HI",
    );
});

test("the links of Node's modules work on Node", async context => {
    const at = folder(context),
        answer = wanted(host(context), Object.entries(needed), members),
        carrier = new Carrier(answer, name => import(name));
    const call = (module, text, ...inputs) => carrier.call("node:" + module, "export declare function " + text, inputs),
        file = join(at, "a.txt"),
        data = { data: new Uint8Array([104, 105, 0]), count: 2 };
    await call("fs", "writeFileSync(file: string, data: string): void;", file, "hi");
    assert.equal(await call("fs", "readFileSync(path: string, options: string): string;", file, "utf8"), "hi");
    const read = await call("fs/promises", "readFile(path: string): Task<uint8[]>;", file);
    assert.deepEqual([read.data.constructor, [...read.data]], [Uint8Array, [104, 105]]);
    const { ok, value: stats } = await settle(call("fs/promises", "stat(path: string): Task<Stats>;", file));
    assert.deepEqual(
        [
            ok,
            await carrier.call("node:fs", "Stats.size(): float64;", [stats]),
            await carrier.call("node:fs", "Stats.isDirectory(): boolean;", [stats]),
        ],
        [true, 2, false],
    );
    const missing = await settle(call("fs/promises", "readFile(path: string): Task<uint8[]>;", join(at, "none")));
    assert.deepEqual([missing.ok, missing.value.code], [false, "ENOENT"]);
    await call("fs", "mkdirSync(path: string, options: MakeDirectoryOptions): string | null;", join(at, "x/y"), {
        recursive: true,
    });
    await call("fs", "rmSync(path: string, options: RmOptions): void;", join(at, "x"), {
        recursive: true,
        force: null,
    });
    assert.deepEqual(await call("fs", "readdirSync(path: string): string[];", at), ["a.txt"]);
    assert.equal(await call("path", "join(...paths: Slice<string>): string;", ["a", "../b"]), "b");
    assert.equal(await call("process", "cwd(): string;"), process.cwd());
    assert.equal((await call("process", "argv(): string[];")).length, process.argv.length);
    assert.equal(
        await call("crypto", "hash(algorithm: string, data: Slice<uint8>): string;", "md5", data),
        "49f68a5c8493ec2c0bf489821c21fc3b",
    );
    assert.equal((await call("crypto", "randomBytes(size: float64): uint8[];", 5)).count, 5);
    assert.deepEqual(await settle(call("timers/promises", "setTimeout(delay: float64): Task<void>;", 1)), {
        ok: true,
        value: undefined,
    });
    const run = await call(
        "child_process",
        "spawnSync(command: string, args: Slice<string>, options: SpawnSyncOptionsWithStringEncoding): SpawnSyncReturns_Object;",
        process.execPath,
        ["-p", "1 + 1"],
        { encoding: "utf8" },
    );
    assert.deepEqual(
        [
            await carrier.call("node:child_process", "SpawnSyncReturns_Object.stdout(): string;", [run]),
            await carrier.call("node:child_process", "SpawnSyncReturns_Object.status(): float64 | null;", [run]),
        ],
        ["2\n", 0],
    );
});

async function describedProgram(source, text, rules) {
    const main = { instance: "app", module: "main.ts", bytes: Buffer.from(source), named: null };
    return accepted(
        api,
        await collect(api, false, [main], {
            source: (instance, module) => ({
                instance,
                module,
                bytes: Buffer.from(
                    inlineDeclarations(
                        text,
                        Object.entries(rules).map(([name, facts]) => ({ name, facts })),
                    ),
                ),
            }),
        }),
    );
}

function selected(program, names) {
    const choices = api.createChoices();
    for (const name of names) {
        api.selectName(choices, position(api, program, "app", "main.ts"), name);
    }
    return prepared(api, program, choices);
}

// Exercise both empty values on entry and the selected spelling on return.
test("nullable handles and lists accept either empty value and return the declared spelling", async () => {
    const types = ["Handle", "string[]"];
    const text =
        'import { attr, native } from "lang:attributes";\nimport { Copy } from "lang:capabilities";\n' +
        'attr(native({ category: "handle", identity: true }));\nexport declare class Handle implements Copy {}\n' +
        types
            .flatMap((type, i) =>
                ["wide", "thin"].flatMap(name => [
                    `export declare function ${name}${i}(take: boolean): ${type} | null;`,
                    `export declare function see${name}${i}(v: ${type} | null): string;`,
                ]),
            )
            .join("\n");
    const names = [...text.matchAll(/function (\w+)\(/g)].map(match => match[1]);
    const rules = Object.fromEntries(names.map(name => [name, { ...quiet, inputs: [lent] }]));
    const source =
        `import { ${names.join(", ")} } from "./foreign.js";` +
        types
            .map(
                (_, i) => `
        export function run${i}(take: boolean): string {
            return seewide${i}(wide${i}(take)) + "/" + seethin${i}(thin${i}(take));
        }`,
            )
            .join("\n");
    const program = await describedProgram(source, text, rules);
    const options = api.createOptions(false);
    const request = selected(program, ["run0", "run1"]);
    for (const { id, name } of api.externals(request)) {
        const send = name.startsWith("see");
        api.linkFunction(options, id, "function", api.libraryExport("./values.mjs", "named", name));
        if (!send) {
            api.linkValue(options, "same", 0);
        }
        api.linkValue(options, name.includes("wide") ? "undefined" : "null", 1);
        if (name.endsWith("1")) {
            api.linkValue(options, "list", 1);
        }
        api.linkValue(options, name.endsWith("1") ? "text" : "unknown", 0);
        if (send) {
            api.linkValue(options, "text", 0);
        }
    }
    const native = `
        export const wide0 = take => take ? "w" : null;
        export const thin0 = take => take ? "x" : undefined;
        export const wide1 = take => take ? ["x"] : undefined;
        export const thin1 = take => take ? ["y"] : null;
        function classify(v) { return v === undefined ? "undefined" : v === null ? "null" : Array.isArray(v) ? v.join("") : typeof v; }
        export { classify as seewide0, classify as seethin0, classify as seewide1, classify as seethin1 };
    `;
    const cwd = sandbox(),
        output = emitted(api, request, options);
    await write(join(cwd, "out"), output, { runtime: "dist/runtime", extra: new Map([["values.mjs", native]]) });
    exercise(
        { cwd, manifest: { exports: output.exports } },
        `
        assert.equal(api.run0(false), "undefined/null");
        assert.equal(api.run0(true), "string/string");
        assert.equal(api.run1(false), "undefined/null");
        assert.equal(api.run1(true), "x/y");
    `,
    );
});

test("a link must agree with the receiver, input and result it describes", async () => {
    async function check(parameter, argument, inputs, bad) {
        const source =
            'import { take } from "./foreign.js"; export function run(): int32 { let x: int32 = 3; return take(' +
            argument +
            "); }";
        const program = await describedProgram(source, "export declare function take(" + parameter + "): int32;", {
            take: { ...quiet, inputs },
        });
        const request = selected(program, ["run"]);
        const [{ id }] = api.externals(request);
        for (const [form, access] of bad) {
            const options = api.createOptions(false);
            api.linkFunction(options, id, form, api.libraryExport("./foreign.mjs", access, "take"));
            for (const _ of inputs) {
                api.linkValue(options, "same", 0);
            }
            api.linkValue(options, "same", 0);
            const { project, diagnostic, internal } = api.emitJavaScript(request, options);
            assert.equal(project, null, form);
            assert.equal(internal, null, form);
            assert.equal(diagnostic.code, "JS_PROVIDER");
            assert.match(diagnostic.message, /has a link that does not fit its inputs/);
        }
    }
    await check(
        "",
        "",
        [],
        [
            ["function", "object"],
            ["make", "named"],
        ],
    );
    await check(
        "x: int32",
        "x",
        [lent],
        [
            ["read", "named"],
            ["write", "named"],
        ],
    );
    await check("x: mut<int32>", "x", [{ ...lent, writes: ["contents", "none"] }], [["function", "named"]]);
});

test("conversions of one union cannot nest unions or repeat a specific kind", async () => {
    const program = await describedProgram(
        'import { accept } from "./foreign.js"; export function run(): int32 { return accept("yes"); }',
        "export declare function accept(value: string | boolean): int32;",
        { accept: { ...quiet, inputs: [lent] } },
    );
    const request = selected(program, ["run"]);
    const [{ id }] = api.externals(request);
    for (const parts of [
        [
            ["union", 2],
            ["text", 0],
            ["text", 0],
        ],
        [
            ["union", 2],
            ["union", 1],
            ["text", 0],
            ["same", 0],
        ],
        [
            ["union", 2],
            ["text", 0],
            ["same", 0],
        ],
    ]) {
        const options = api.createOptions(false);
        api.linkFunction(options, id, "function", api.libraryExport("./choice.mjs", "named", "accept"));
        for (const [kind, count] of parts) {
            api.linkValue(options, kind, count);
        }
        api.linkValue(options, "same", 0);
        const result = api.emitJavaScript(request, options);
        assert.equal(result.internal, null);
        if (parts.length === 3 && parts[2][0] === "same") {
            assert.ok(result.project);
        } else {
            assert.equal(result.diagnostic.code, "JS_PROVIDER");
            assert.match(result.diagnostic.message, /has a link that does not fit its inputs/);
        }
    }
});

test("an optional field stays absent and undefined crosses the boundary", () => {
    const detail = {
        types: `export interface Options { title: string; extra?: string; }
            export function blank(value: Options, extra: string | undefined, index: number, ok: boolean): boolean;`,
        code: `export function blank(value, extra, index, ok) {
            return value.title === "A" && !("extra" in value) && extra === undefined && index === 2 && ok === true;
        }`,
    };
    const output = built(
        { detail },
        `
        import { blank, Options } from "detail";
        export function run(): boolean { return blank(new Options("A"), null, 2, true); }
    `,
        ["run"],
    );
    exercise(output, "assert.equal(api.run(), true);");
});
