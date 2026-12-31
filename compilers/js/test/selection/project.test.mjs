import { caseAPI } from "../support/adapter.mjs";
import { projectOf } from "../../../shared/test/cases/read.mjs";
import { build } from "../../../shared/test/cases/current.mjs";
import { inlineDeclarations } from "../../../shared/test/program/build.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import * as api from "@tsonic/javascript";
import { accepted, emitted, position, prepared, providers } from "../../build/project.mjs";
import { quiet } from "../support/foreign.mjs";
import { store, texts } from "../support/build.mjs";

const provider =
    'export const calls = [];\nexport function run() { calls.push("run"); }\nexport function other() { calls.push("other"); }\n';
const run = "export function run(): void {}";

function project(files, { roots = ["main.ts"], application = false, rules, driver = false } = {}) {
    const modules = [];
    for (const [module, source] of Object.entries(files)) {
        if (source !== null) {
            const declarations = Object.entries(rules?.[module] ?? {}).map(([name, facts]) => ({ name, facts }));
            modules.push({ instance: "app", module, text: inlineDeclarations(source, declarations) });
        }
    }
    const input = projectOf({
        modules,
        roots: roots.map(module => ["app", module]),
        library: !application,
        ambient: { app: ["lang:all"] },
    });
    return accepted(api, build(driver ? caseAPI : api, input));
}

function choose(program, names) {
    const choices = api.createChoices();
    for (const item of names) {
        if (typeof item === "number") {
            api.selectEntry(choices, item);
        } else {
            const [file, name] = Array.isArray(item) ? item : ["main.ts", item];
            api.selectName(choices, typeof file === "number" ? file : position(api, program, "app", file), name);
        }
    }
    return choices;
}

function refuse(program, names, reason, index) {
    const { request, issue } = api.prepareJavaScript(program, choose(program, names));
    assert.equal(request, null);
    assert.deepEqual([issue.reason, issue.position], [reason, index]);
}

function output(program, names = ["run"], options = api.createOptions(false)) {
    return emitted(api, prepared(api, program, choose(program, names)), options);
}

function diagnostic(program, names, options = api.createOptions(false)) {
    const request = prepared(api, program, choose(program, names));
    const { internal, project, diagnostic } = api.emitJavaScript(request, options);
    assert.equal(internal, null);
    assert.equal(project, null);
    return diagnostic;
}

test("types of definitions that nothing reaches are not in the output", async () => {
    const make = extra =>
        project({
            "main.ts":
                extra +
                `
        class Box { value: int32; constructor() { this.value = 1; } }
        function take(b: Box): int32 { return b.value; }
        export function run(): int32 { return take(new Box()); }`,
        });
    const left = await make("class Unused { fields: { name: string }[]; constructor(){ this.fields = []; } }");
    const right = await make("");
    for (const worker of [false, true]) {
        const files = p => texts(output(p, ["run"], api.createOptions(worker)));
        assert.deepEqual(files(left), files(right));
    }
});

test("the interface of the frontend lists the modules and the entries that a selection names", async () => {
    const files = { "main.ts": run, "other.ts": "function halt(): void {} export { halt as stop };" };
    const program = await project(files, { roots: Object.keys(files) });
    const modules = api.programModules(program.program);
    assert.deepEqual(
        modules.map(row => row.module),
        Object.keys(files),
    );
    for (const row of modules) {
        assert.deepEqual(Object.keys(row), ["instance", "module", "path"]);
    }
    assert.deepEqual(
        api.programEntries(program.program).map(({ root, name }) => ({ root, name })),
        [
            { root: 0, name: "run" },
            { root: 1, name: "stop" },
        ],
    );
});

// R458
test("an application emits its main and selects nothing", async () => {
    const program = await project({ "main.ts": "export function main(): void {}" }, { application: true });
    const { launcher, exports, files } = output(program, []);
    assert.equal(launcher, "start.mjs");
    assert.deepEqual(
        exports.map(row => ({ ...row })),
        [{ module: "app/main.mjs", types: null, name: "main", parameters: [], result: "Direct", takeBack: [] }],
    );
    assert.deepEqual(
        files.map(file => file.path),
        ["app/main.mjs", "start.mjs"],
    );
    for (const name of ["main", 0]) {
        refuse(program, [name], "ApplicationChoices", null);
    }
});

test("a library needs a selection that its roots export", async () => {
    const files = { "main.ts": run, "other.ts": "function inner(): void {}" };
    const program = await project(files, { roots: Object.keys(files) });
    refuse(program, [], "NoLibraryEntry", null);
    refuse(program, ["absent"], "Missing", 0);
    refuse(program, ["run", "absent"], "Missing", 1);
    refuse(program, [["other.ts", "inner"]], "Missing", 0);
    refuse(program, [[2, "run"]], "InvalidRoot", 0);
    refuse(program, [1], "InvalidId", 0);
});

// R459
test("an exported name must select one function", async () => {
    const program = await project({
        "main.ts": `
        export function size(value: int32): int32 { return value; }
        export function size(value: boolean): int32 { return 2; }`,
    });
    refuse(program, ["size"], "Ambiguous", 0);
    assert.deepEqual(
        output(program, [1]).exports.map(row => row.name),
        ["size"],
    );
    refuse(program, [0, 1], "Repeated", 1);
});

test("the same function under one name is one entry, but can be exported only once", async () => {
    const program = await project({ "main.ts": run });
    assert.equal(output(program).exports.length, 1);
    refuse(program, [0, "run"], "Repeated", 1);
    refuse(program, ["run", "run"], "Repeated", 1);
});

test("nothing is exported to the caller as then", async () => {
    const message = "Export then under a different name for safe dynamic import";
    for (const main of ["export function then(): void {}", 'export { run as then } from "./leaf";']) {
        const program = await project({ "main.ts": main, "leaf.ts": run });
        const { code, message: reason, site } = diagnostic(program, ["then"]);
        assert.deepEqual([code, reason, site.source], ["JS_EXPORT", message, "main.ts"]);
        assert.ok(site.start >= 0 && site.start <= main.indexOf("then"));
    }
    const application = await project(
        { "main.ts": "function then(): void {} export { then as main };" },
        { application: true },
    );
    const denied = diagnostic(application, []);
    assert.deepEqual(
        [denied.code, denied.message, denied.site.source, denied.site.start],
        ["JS_EXPORT", message, "main.ts", 0],
    );
});

test("two roots can export the same name", async () => {
    const files = { "main.ts": run, "other.ts": run };
    const program = await project(files, { roots: Object.keys(files) });
    const out = output(program, ["run", ["other.ts", "run"]]);
    assert.deepEqual(
        out.exports.map(({ module, name }) => module + " " + name),
        ["app/main.mjs run", "app/other.mjs run"],
    );
});

test("the manifest keeps the order of the selection", async () => {
    const program = await project({ "main.ts": ["a", "b", "c"].map(name => run.replace("run", name)).join("\n") });
    assert.deepEqual(
        output(program, [2, "a", "b"]).exports.map(row => row.name),
        ["c", "a", "b"],
    );
});

test("only what the selection needs is emitted", async () => {
    const program = await project(
        {
            "main.ts": `import { inner } from "./leaf";
            import { print } from "./native";
            import { nobody } from "./unused";
            export function run(): int32 { return inner(); }
            export function show(): void { nobody(); print(); }`,
            "leaf.ts": "export function inner(): int32 { return 7; }",
            "unused.ts": "export function nobody(): void {}",
            "native.ts": "export declare function print(): void;",
        },
        { rules: { "native.ts": { print: quiet } } },
    );
    const out = output(program),
        files = texts(out);
    assert.deepEqual(Object.keys(files), ["app/main.mjs", "app/leaf.mjs"]);
    assert.deepEqual(out.bindings, []);
    assert.doesNotMatch(files["app/main.mjs"], /show/);
    const at = await store(out);
    assert.equal((await import(at(out.exports[0].module))).run(), 7);
});

// The leaf's effect is observed in every case, even when the only use is a release.
const owner = `export class File {
    id: int32;
    constructor() { this.id = 1; }
    @drop close(this: mut<File>): void { note(); }
}`;
const ways = {
    "a call": "needed();",
    "a function value": "invoke(needed);",
    "a function inside a constant": "const box: Table = { item: { call: needed } }; box.item.call();",
    "a function inside an array that is mostly empty": `
        const values: Maybe[9] = [null, null, null, null, needed, null, null, null, null];
        const f: borrow<Maybe> = values[4]; if (f !== null) f();`,
    "a module constant": "if (table[0] === 7) needed();",
    "a closure": "invoke((): void => { needed(); });",
    "a release": "const file = new File();",
    "a captured owner": "const file = new File(); const saved = move((): void => { see(file); });",
    "an interface member": "const value: Seen = new View(); value.draw();",
    "the release of an interface value": "const value: Seen = new OwnedView();",
};
for (const [name, use] of Object.entries(ways)) {
    test("a body needs a function through " + name, async () => {
        const program = await project(
            {
                "main.ts": `
            import { File, View, OwnedView, Seen, needed, table } from "./leaf";
            type Action = () => void;
            type Maybe = Action | null;
            type Item = { call: Action };
            type Table = { item: Item };
            function invoke(f: Action): void { f(); }
            function see(file: File): void {}
            export function run(): void { ${use} }`,
                "leaf.ts": `
            declare function note(): void;
            export const table: int32[2] = [7, 9];
            export function needed(): void { note(); }
            ${owner}
            export interface Seen { draw(): void; }
            export class View implements Seen { draw(): void { note(); } }
            export class OwnedView implements Seen {
                draw(): void {}
                @drop close(this: mut<OwnedView>): void { note(); }
            }`,
            },
            { rules: { "leaf.ts": { note: quiet } } },
        );
        const { link, emit } = bindings(program, ["run"]);
        link("note");
        const out = emit();
        assert.deepEqual(
            out.files.map(file => file.path),
            ["app/main.mjs", "app/leaf.mjs"],
        );
        const at = await store(out, { "provider.mjs": provider });
        (await import(at(out.exports[0].module))).run();
        assert.deepEqual((await import(at("../provider.mjs"))).calls, ["run"]);
    });
}

test("a task or an exported owner needs the release hook, a plain local release does not", async () => {
    const program = await project(
        {
            "main.ts": `import { File } from "./leaf";
            export async function task(): Task<File> { return new File(); }
            export function make(): File { return new File(); }
            export function close(input: owned<File>): void {}
            export function plain(f: File): void { const other = f.id; }`,
            "leaf.ts": "declare function note(): void; " + owner,
        },
        { driver: true, rules: { "leaf.ts": { note: quiet } } },
    );
    for (const name of ["task", "make"]) {
        const { link, emit } = bindings(program, [name, "close"]);
        link("note");
        const out = emit();
        const modules = ["app/main.mjs", "app/leaf.mjs"];
        if (name === "task") {
            // Only the task selects the shared frame driver.
            modules.push("driver/frame.mjs");
            assert.match(texts(out)["driver/frame.mjs"], /function accept\(/);
        }
        assert.deepEqual(
            out.files.map(file => file.path),
            modules,
        );
        assert.deepEqual(
            out.exports[0].takeBack.map(row => row.path),
            [name === "task" ? ["delivery"] : []],
        );
        const at = await store(out, { "provider.mjs": provider });
        const main = await import(at(out.exports[0].module));
        main.close(await main[name]());
        assert.deepEqual((await import(at("../provider.mjs"))).calls, ["run"]);
    }
    const plain = output(program, ["plain"]);
    assert.deepEqual(
        plain.files.map(file => file.path),
        ["app/main.mjs"],
    );
    assert.deepEqual(plain.bindings, []);
});

test("functions that call each other in a circle are found once", async () => {
    const program = await project({
        "main.ts":
            'import { second } from "./leaf"; export function first(n: int32): int32 { return n === 0 ? 1 : second(n - 1); }',
        "leaf.ts":
            'import { first } from "./main"; export function second(n: int32): int32 { return n === 0 ? 2 : first(n - 1); }',
    });
    const out = output(program, ["first"]),
        at = await store(out);
    assert.equal(out.files.length, 2);
    const { first } = await import(at(out.exports[0].module));
    assert.deepEqual([first(10), first(11)], [1, 2]);
});

test("link names keep the names for the caller and get a number if they are taken", async () => {
    const files = {
        "main.ts": `import { size, then, table } from "./leaf";
            export function all(): int32 { return size(true) + size(1) + size("a") + then() + table[0]; }`,
        "leaf.ts": `export function size(v: boolean): int32 { return 1; }
            export function size(v: int32): int32 { return 2; }
            export function size(v: string): int32 { return 4; }
            export function then(): int32 { return 8; }
            export function size_1(): int32 { return 16; }
            export const table: int32[1] = [8];`,
    };
    const program = await project(files, { roots: Object.keys(files) });
    const own = api.programEntries(program.program).findIndex(row => row.name === "size");
    assert.notEqual(own, -1);
    const out = output(program, [own, ["leaf.ts", "size_1"], "all"]);
    const at = await store(out),
        leaf = await import(at(out.exports[0].module));
    assert.equal((await import(at(out.exports[2].module))).all(), 23);
    assert.equal(leaf.size(true), 1);
    assert.equal(leaf.size_1(), 16);
    assert.equal(leaf.then, undefined);
    assert.deepEqual(
        Object.keys(leaf).filter(name => name.startsWith("size")),
        ["size", "size_1", "size_2", "size_3"],
    );
    assert.equal(leaf.then_1(), 8);
});

test("a root exports a function of another module again", async () => {
    const files = {
        "main.ts": 'export { shown as outer, shown as twice } from "./leaf";',
        "leaf.ts": "function inner(): void {} export { inner as shown };",
    };
    const program = await project(files, { roots: Object.keys(files) });
    const out = output(program, ["outer", "twice", ["leaf.ts", "shown"]]),
        at = await store(out);
    const [outer, own] = [await import(at(out.exports[0].module)), await import(at(out.exports[2].module))];
    assert.deepEqual([Object.keys(outer), Object.keys(own)], [["outer", "twice"], ["shown"]]);
    assert.equal(outer.outer, own.shown);
    assert.equal(outer.twice, own.shown);
});

// A declaration's identifier belongs to the checked program. These fixtures
// have one declaration per name. Unrequested links also exercise selection.
function bindings(program, names = ["run"], worker = false) {
    const request = prepared(api, program, choose(program, names));
    const requested = providers(api, request);
    const options = api.createOptions(worker);
    function id(name) {
        const matches = requested.filter(site => site.name === name);
        assert.equal(matches.length, 1, name);
        return matches[0].id;
    }
    function link(declaration, { form = "native", access = "named", name = "run", values = [] } = {}) {
        api.linkFunction(options, id(declaration), form, api.libraryExport("../provider.mjs", access, name));
        for (const [conversion, parts] of values) {
            api.linkValue(options, conversion, parts);
        }
    }
    return { id, link, options, emit: () => emitted(api, request, options) };
}

const imports = 'import { print, open, last } from "./native";\n';

function linkedProgram(body, { change = false, leaf = null, application = false } = {}) {
    const functions = ["print", "open", "last", "none"];
    const rules = Object.fromEntries(functions.map(name => [name, quiet]));
    if (change) {
        rules.print = { ...quiet, inputs: [{ escapes: "no", writes: ["replace", "none"] }] };
    }
    const native = functions
        .map(name => {
            const input = change && name === "print" ? "x: mut<int32>" : "";
            return `export declare function ${name}(${input}): void;`;
        })
        .join("\n");
    const main = imports + body;
    return project(
        { "main.ts": main, "native.ts": native, "leaf.ts": leaf },
        { application, rules: { "native.ts": rules } },
    );
}

test("a function without a body is imported from its native file, and its module has no file", async () => {
    const program = await linkedProgram("export function run(): void { open(); print(); open(); }");
    const { options, link, id, emit } = bindings(program);
    for (const [unused, form] of [
        ["none", "function"],
        ["none", "native"],
        ["another", "native"],
    ]) {
        api.linkFunction(options, unused, form, api.libraryExport("../provider.mjs", "named", "run"));
    }
    link("print");
    link("open", { name: "other" });
    const out = emit(),
        at = await store(out, { "provider.mjs": provider });
    assert.deepEqual(
        out.files.map(file => file.path),
        ["app/main.mjs"],
    );
    assert.deepEqual(
        out.bindings.map(row => ({ ...row })),
        ["open", "print"].map(name => ({ id: id(name), name, specifier: "../provider.mjs" })),
    );
    (await import(at(out.exports[0].module))).run();
    assert.deepEqual((await import(at("../provider.mjs"))).calls, ["other", "run", "other"]);
});

test("a function of a library is written once in each module that uses it, and its module is imported once", async () => {
    const program = await linkedProgram(
        'import { inner } from "./leaf"; export function run(): void { inner(); open(); last(); }',
        {
            leaf: 'import { print } from "./native"; export function inner(): void { print(); print(); }',
        },
    );
    const { link, emit } = bindings(program),
        result = { form: "function", values: [["same", 0]] };
    link("print", result);
    link("open", { ...result, access: "member", name: "other" });
    link("last", { ...result, access: "named", name: "default" });
    const out = emit(),
        files = texts(out);
    assert.equal(files[out.exports[0].module].match(/^import .*provider/gm).length, 1);
    assert.equal(files["app/main.mjs"].match(/^function print/gm).length, 1);
    const at = await store(out, {
        "provider.mjs":
            provider + 'const all = () => { calls.push("all"); };\nall.other = other;\nexport default all;\n',
    });
    (await import(at(out.exports[0].module))).run();
    assert.deepEqual((await import(at("../provider.mjs"))).calls, ["run", "run", "other", "all"]);
});
const several = [
    ["same", 0],
    ["same", 0],
];
for (const [name, options, problem] of [
    ["is missing", null, "no JavaScript provider"],
    ["has too many values", { form: "function", values: several }, "a link that does not fit its inputs"],
    ["has no value for the result", { form: "function" }, "a link that does not fit its inputs"],
    ["is for a native file and has a value", { values: [["same", 0]] }, "a link that does not fit its inputs"],
    [
        "has a conversion without its part",
        { form: "function", values: [["null", 1]] },
        "a link that does not fit its inputs",
    ],
    [
        "has a conversion with a wrong number of parts",
        {
            form: "function",
            values: [
                ["same", 1],
                ["same", 0],
            ],
        },
        "a link that does not fit its inputs",
    ],
    [
        "has a union of what cannot be told apart",
        {
            form: "function",
            values: [
                ["union", 1],
                ["null", 1],
                ["same", 0],
            ],
        },
        "a link that does not fit its inputs",
    ],
    [
        "writes a value and gets none",
        { form: "write", access: "member", values: several },
        "a link that does not fit its inputs",
    ],
    [
        "is for a library and lends a place",
        { form: "function", values: several, change: true },
        "a link that does not fit its inputs",
    ],
]) {
    test("a link is refused if it " + name, async () => {
        const { change = false, ...descriptor } = options ?? {};
        const body = change ? "let n: int32 = 0; print(n);" : "print();";
        const source = "export function run(): void { " + body + " }";
        const program = await linkedProgram(source, { change });
        const { options: supplied, link } = bindings(program);
        if (options) {
            link("print", descriptor);
        }
        const { code, message, site } = diagnostic(program, ["run"], supplied);
        assert.deepEqual([code, message, site.source], ["JS_PROVIDER", "print has " + problem, "main.ts"]);
        assert.equal(site.start, imports.length + source.indexOf("print"));
    });
}

test("two links are refused at the first use, also if it is a constant", async () => {
    const source = "function take(f: () => void): void { f(); } export function run(): void { take(print); }";
    const program = await linkedProgram(source);
    const { options, link } = bindings(program);
    link("print");
    link("print");
    const { code, message, site } = diagnostic(program, ["run"], options);
    assert.deepEqual([code, message, site.source], ["JS_PROVIDER", "print has two links", "main.ts"]);
    assert.equal(site.start, imports.length + source.lastIndexOf("take"));
});

test("the manifest says which parameters are addresses", async () => {
    const program = await project({
        "main.ts": `
        class Pixel { value: int32; constructor() { this.value = 0; } }
        export function raise(n: int32, target: mut<int32>, pixel: mut<Pixel>): void {
            target = n; pixel.value += n;
        }`,
    });
    assert.deepEqual(output(program, ["raise"]).exports[0].parameters, ["Direct", "Location", "Location"]);
});

test("a value is direct if an external function has the same type", async () => {
    const program = await project(
        {
            "main.ts": `
        declare function print(): int32;
        function take(a: () => int32, b: () => int32): int32 { return a() + b(); }
        export function count(): int32 { return 1; }
        export function run(): int32 { return take(count, print); }`,
        },
        { rules: { "main.ts": { print: quiet } } },
    );
    const { link, emit } = bindings(program, ["count", "run"]);
    link("print");
    assert.equal(emit().exports[0].result, "Direct");
});

test("helpers for the end of a captured input reach the innermost of 300 nested classes", async () => {
    let source =
        "class Item0 { number:int32; constructor(){ this.number = 1; } @drop close(this: mut<Item0>): void { this.number += 1; } }\n";
    for (let i = 1; i <= 300; ++i) {
        source += `class Item${i} {
        part: Item${i - 1};
        constructor(p: owned<Item${i - 1}>) { this.part = move(p); }
    }\n`;
    }
    source += `function see(v: Item300): void {}
        export function deep(v: owned<Item300>): void {
            const use = move((): void => { see(v); });
        }`;
    const program = await project({ "main.ts": source });
    const result = output(program, ["deep"]);
    const at = await store(result),
        { deep } = await import(at(result.exports[0].module));
    const inner = { number: 1 };
    let value = inner;
    for (let i = 1; i <= 300; ++i) {
        value = { part: value };
    }
    deep(value);
    assert.equal(inner.number, 2);
});

for (const worker of [false, true]) {
    test("an application runs" + (worker ? " with worker" : "") + ", with the runtime files it uses", async () => {
        const program = await linkedProgram(
            `
        function report(n: int32): void { if (4 / n === 1) print(); }
        export function main(): void { report(4); }
    `,
            { application: true },
        );
        const { link, emit } = bindings(program, [], worker);
        link("print");
        const out = emit();
        assert.deepEqual(out.runtime.toSorted(), ["fault.mjs"]);
        assert.deepEqual(
            out.files.map(file => file.path),
            ["app/main.mjs", "start.mjs"],
        );
        const at = await store(out, {
            "provider.mjs":
                'import { isMainThread } from "node:worker_threads";\nexport function run() { console.log(isMainThread ? "main" : "worker"); }\n',
        });
        assert.equal(
            execFileSync(process.execPath, [fileURLToPath(at("start.mjs"))], { encoding: "utf8", timeout: 15000 }),
            "main\n",
        );
    });
}

test("the output is the same for the same program", async () => {
    const files = {
        "main.ts": 'import { inner } from "./leaf"; export function run(): void { inner(); }',
        "leaf.ts": "export function inner(): void {}",
    };
    assert.deepEqual(output(await project(files)), output(await project(files)));
});

test("a conversion must fit each part of the closed callback before emission", async () => {
    const text =
        "declare function apply(f: (n: int32) => void): void; export function run(): void { apply((n: int32): void => {}); }";
    const apply = {
        ...quiet,
        fails: true,
        reenters: true,
        inputs: [{ escapes: "no", calls: ["during", "repeated"], accepts: "passes" }],
    };
    const declared = inlineDeclarations(text, [{ name: "apply", facts: apply }]);
    const program = await project({ "main.ts": declared });
    const check = rows => {
        const { options, id } = bindings(program);
        api.linkFunction(options, id("apply"), "function", api.libraryExport("sample", "named", "apply"));
        for (const [form, count = 0] of rows) {
            api.linkValue(options, form, count);
        }
        return options;
    };
    const same = ["same"];
    const callback = ["function", 2];
    const good = [callback, same, same];
    assert.ok(output(program, ["run"], check([...good, same])));
    for (const parts of [
        [["function", 1], same, same],
        [["function", 3], same, same, same, same],
        [["rest", 2], same, same, same],
        [["list", 1], same, same],
        [callback, ["list", 1], same, same, same],
        [callback, ["text"], same, same],
        [...good, ["task", 1], same],
        [...good, ["spread", 1], same],
        [...good, ["union", 1], same],
        [...good, ["data"]],
        [...good, ["null", 1], same],
    ]) {
        const { code, site } = diagnostic(program, ["run"], check(parts));
        assert.equal(code, "JS_PROVIDER", JSON.stringify(parts));
        assert.equal(site.start, declared.lastIndexOf("apply"));
    }
});

test("a provider refusal names the first demanding application through its closure too", async () => {
    for (const body of ["missing();", "const run = (): void => { missing(); }; run();"]) {
        const header = "declare function missing(): void; function relay<T>(n: T): void { " + body + " } ";
        const run = "export function run(): void { relay<int32>(1); relay<string>('x'); }";
        const other = "export function other(): void { relay<string>('x'); relay<int32>(1); }";
        const declared = inlineDeclarations(header + run + other, [{ name: "missing", facts: quiet }]);
        const program = await project({ "main.ts": declared });
        for (const [name, argument] of [
            ["run", "int32"],
            ["other", "string"],
        ]) {
            const { code, message, site } = diagnostic(program, [name]);
            assert.equal(code, "JS_PROVIDER");
            assert.equal(message, "missing has no JavaScript provider in relay<" + argument + ">");
            assert.equal(site.start, declared.lastIndexOf("missing"));
        }
    }
});
