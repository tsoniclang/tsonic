import { build } from "../../cases/current.mjs";
import { projectOf, readFileOfCases } from "../../cases/read.mjs";
import { stateFacts } from "../../../bootstrap/statements.mjs";
import { inlineDeclarations } from "../build.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";

function externalOrigins(compile, whole) {
    test("empty origins require an explicit no escape from every external input", () => {
        const entry = `import { log } from "./native.ts";
            export function run(a: string): origins<() => string, never> { return log(a, 5); }`;
        const plain = "export declare function log(a: string, count: int32): origins<() => string, never>;";
        const no = { escapes: "no" };
        function check(inputs, refused = []) {
            const named = [{ id: "log", name: "log", facts: { ...whole, inputs } }];
            compile(entry, { native: plain, named, refused });
        }
        check([no, no]);
        check([no, {}], ["EXTERNAL02"]);
        check([{ escapes: "result" }, no], ["EXTERNAL02"]);
        const native = "export declare function log(a: string): () => string;";
        const named = [{ id: "log", name: "log", facts: { ...whole, inputs: [no] } }];
        compile(entry.replace("log(a, 5)", "log(a)"), { native, named, refused: ["EXTERNAL02"] });
    });

    test("empty origins also check the receiver of an external method", () => {
        const native = "export declare class Handle { reader(this: Handle): origins<() => string, never>; }";
        const entry = `import { Handle } from "./native.ts";
            export function run(h: Handle): origins<() => string, never> { return h.reader(); }`;
        for (const receiver of [{ escapes: "no" }, { escapes: "result" }, {}]) {
            const named = [
                { name: "Handle", id: "handle", facts: { category: "owner", release: "platform" } },
                { name: "Handle.reader", id: "reader", facts: { ...whole, receiver } },
            ];
            compile(entry, { native, named, refused: receiver.escapes === "no" ? [] : ["EXTERNAL02"] });
        }
    });
}

function externalFailures(client, compile, whole, range) {
    test("failure detail reads one Error and returns an owned optional nominal value", () => {
        const native = "export class D {}\nexport declare function inspect(error: Error): D | null;";
        const entry =
            'import { inspect } from "./native.ts"; export function run(e: Error): void { const d = inspect(e); }';
        const facts = { ...whole, reenters: false, inputs: [{ escapes: "no" }] };
        const named = [{ name: "inspect", id: "inspection", facts }];
        const program = compile(entry, { native, named });
        assert.equal(client().runtimeRole(program, 0), null);
        assert.equal(client().entryFailure(program), false);
        compile(entry, { native: native.replace("D | null", "string | null"), named });
        facts.inputs[0].escapes = "result";
        compile(entry, { native, named, refused: ["EXTERNAL02"] });
    });

    test("a native declaration cannot take the common frame's error reporting role", () => {
        const native = "export declare function uncaught(error: owned<Error>): void;";
        const facts = {
            ...whole,
            runtime: "task.uncaught",
            reenters: true,
            thread: "program",
            inputs: [{ keeps: true }],
        };
        const named = [{ name: "uncaught", id: "offer", facts }];
        const entry = 'import { uncaught } from "./native.ts"; export function run(): void {}';
        compile(entry, { native, named, refused: ["ATTR03"] });
    });

    test("only exclusive contents access can mark the original report offered", () => {
        const native = "export declare function claim(error: mut<Error>): boolean;";
        const entry =
            'import { claim } from "./native.ts"; export function take(e: mut<Error>): boolean { return claim(e); }';
        const inputs = [{ escapes: "no", writes: ["contents", "none"] }];
        const facts = { ...whole, runtime: "failure.claim", inputs, reenters: false };
        const named = [{ name: "claim", id: "mark", facts }];
        assert.equal(client().runtimeRole(compile(entry, { native, named }), 0), "failure.claim");
        compile(entry.replace("e: mut<Error>", "e: Error"), { native, named, refused: ["ACCESS01"] });
        const unused = 'import { claim } from "./native.ts"; export function run(): void {}';
        for (const change of [
            { fails: true },
            { thread: "program" },
            { reenters: true },
            { inputs: [{ escapes: "no" }] },
            ...["none", "replace"].map(write => ({ inputs: [{ escapes: "no", writes: [write, "none"] }] })),
        ]) {
            compile(unused, {
                native,
                named: [{ ...named[0], facts: { ...facts, ...change } }],
                refused: ["EXTERNAL02"],
            });
        }
        for (const wrong of [native.replace("boolean", "int32"), native.replace("mut<Error>", "mut<int32>")]) {
            compile(unused, { native: wrong, named, refused: ["EXTERNAL02"] });
        }
        compile(unused, {
            native: native.replace("mut<Error>", "Error"),
            named: [{ ...named[0], facts: { ...facts, inputs: [{ escapes: "no" }] } }],
            refused: ["EXTERNAL02"],
        });
    });

    test("typed failure construction distinguishes an absent code from no detail", () => {
        const native =
            "export declare function raise(kind: uint32 | null, code: int32 | string | null, message: string, place: string): never;";
        const entry =
            'import { raise } from "./native.ts"; export function fail(): void { raise(null, null, "test", "origin"); }';
        const facts = {
            ...whole,
            runtime: "failure.host",
            fails: true,
            ends: false,
            reenters: false,
            inputs: range(4).map(() => ({ escapes: "no" })),
        };
        const named = [{ name: "raise", id: "fault", facts }];
        assert.equal(client().runtimeRole(compile(entry, { native, named }), 0), "failure.host");
        for (const invalid of [native.replace("never", "void"), native.replace("int32 | string", "uint32 | string")]) {
            compile(entry, { native: invalid, named, refused: ["EXTERNAL02"] });
        }
    });
}

function moduleSignatures(client, compile, whole, range, use) {
    test("a program-thread archive entry cannot be reached by a Send method", () => {
        const native =
            "export declare function use<T extends Send>(x: T): void; export declare function local(): void;";
        const entry = `import { use, local } from "./native.js";
            class A { work(): void { unsafe(() => local()); } }
            export function run(a: A): void { use<A>(a); }`;
        const facts = {
            ...whole,
            foreign: { symbol: "local", archive: "host" },
            reenters: false,
            requires: { text: "Use the selected host." },
            inputs: [],
        };
        for (const thread of ["any", "program"]) {
            const local = { name: "local", id: "lib#2", facts: { ...facts, thread } };
            compile(entry, { native, named: [use, local], refused: thread === "any" ? [] : ["SEND01"] });
        }
    });

    test("an unused module signature retains the declaration ids of closed and open native classes", () => {
        const native = `export declare class Address<T extends Plain> implements Copy {}
            export declare class Calendar implements Copy {}
            export class Local {}
            export declare function inspect<T extends Plain>(p: Address<T>, when: Calendar, local: Local, n: int32): void;`;
        const named = [
            {
                name: "Address",
                id: "reader#ptr",
                facts: {
                    runtime: "pointer.Pointer",
                    category: "handle",
                    identity: true,
                    types: [{ takes: "any", storage: "absent" }],
                },
            },
            { name: "Calendar", id: "reader#time", facts: { category: "handle", identity: true } },
            {
                name: "inspect",
                id: "reader#inspect",
                facts: { ...whole, types: [{ takes: "any" }], inputs: [{}, {}, { escapes: "no" }, {}] },
            },
        ];
        const entry = 'import { inspect } from "./native.ts"; export function run(): void {}';
        const program = compile(entry, { native, named });
        assert.equal(client().externalCount(program), 0);
        const entries = range(client().typeCount(program)).map(i =>
            range(3)
                .map(field => client().classField(program, i, field))
                .join("/"),
        );
        const source = inlineDeclarations(native, named);
        const link = name => "source:app/native.ts#" + source.indexOf("export declare class " + name);
        for (const expected of [
            link("Address") + "/pointer.Pointer/open",
            link("Calendar") + "//closed",
            "local//closed",
            "none/none/none",
        ]) {
            assert.ok(entries.includes(expected), expected);
        }
    });

    test("a source declaration cannot bind a platform module by rule", () => {
        const native = "export declare function root(value: float64): float64;";
        const foreign = { module: "std.math", name: "sqrt" };
        const named = [{ name: "root", id: "root", facts: { ...whole, foreign, inputs: [{}] } }];
        compile('import { root } from "./native"; export function run(): void {}', {
            native,
            named,
            refused: ["ATTR03"],
        });
    });
}

function foreignLinks(client, compile, whole, range) {
    test("a foreign link preserves symbol, package archive key and count slots on the actual operation", () => {
        const native =
            "export declare function copy(input: Slice<uint8>, size: uint64, output: mut<Slice<uint8>>, capacity: uint64): uint32;";
        const entry = `import { copy } from "./native.ts";
    export function use(): uint32 {
        const bytes: uint8[] = [1];
        let output: uint8[] = [0];
        return unsafe(() => copy(bytes, 1, output, 1));
    }`;
        const foreign = { symbol: "copy_bytes", archive: "bytes" };
        const inputs = [
            { escapes: "no", byteCount: 1 },
            {},
            { escapes: "no", writes: ["contents", "none"], byteCount: 3 },
            {},
        ];
        const facts = {
            ...whole,
            foreign,
            reenters: false,
            requires: { text: "Supply stable disjoint buffers of the exact size." },
            inputs,
        };
        const named = changes => [{ name: "copy", id: "direct", facts: { ...facts, ...changes } }];
        compile(entry, { native, named: named({ thread: "program" }) });
        const program = compile(entry, { native, named: named({}) });
        assert.deepEqual(
            range(2).map(i => client().foreignLink(program, i)),
            ["copy_bytes", "bytes"],
        );
        assert.deepEqual(
            range(4).map(i => client().countInput(program, i)),
            [1, null, 3, null],
        );
        const use = 'import { copy } from "./native.ts"; export function run(): void {}';
        const file = compile(entry, { native, named: named({ foreign: undefined }) });
        assert.deepEqual(
            range(4).map(i => client().countInput(file, i)),
            [1, null, 3, null],
        );
        assert.equal(client().foreignLink(file, 0), "");
        compile(use, {
            native,
            named: named({ foreign: undefined, requires: "nothing" }),
            refused: ["EXTERNAL02", "EXTERNAL02"],
        });
        compile(use, {
            native: native.replace("uint64", "uint32"),
            named: named({ foreign: undefined }),
            refused: ["EXTERNAL02"],
        });
        for (const changes of [
            { runtime: "failure.host" },
            { fails: true },
            { reenters: true },
            { requires: "nothing" },
            { thread: { input: 0 } },
            { thread: undefined },
            ...[{}, { byteCount: 0 }, { byteCount: 2 }, { byteCount: 4 }].map(row => ({
                inputs: [{ escapes: "no", ...row }, ...inputs.slice(1)],
            })),
        ]) {
            compile(use, { native, named: named(changes), refused: ["EXTERNAL02"] });
        }
        for (const invalid of [
            native.replace("uint64", "uint32"),
            native.replace("uint8", "int8"),
            native.replace("uint32", "string"),
        ]) {
            compile(use, { native: invalid, named: named({}), refused: ["EXTERNAL02"] });
        }
        for (const change of [
            { symbol: "copy bytes" },
            { archive: "" },
            { abi: "system" },
            { archives: { linux: "../bad.a" } },
            { archives: { macos: "/bad.a" } },
        ]) {
            compile(use, { native, named: named({ foreign: { ...foreign, ...change } }), refused: ["ATTR03"] });
        }
        for (const byteCount of [-1, 1.5, 4294967296]) {
            compile(use, {
                native,
                named: named({ inputs: [{ escapes: "no", byteCount }, ...inputs.slice(1)] }),
                refused: ["ATTR03"],
            });
        }
    });
}

function describedThread(client) {
    test("a missing thread in a description restricts calls to the program thread", async () => {
        const api = client();
        const folder = new URL("../../cases/corpus/", import.meta.url);
        const rows = await readFileOfCases(folder, "modules/descriptions/described-inputs");
        const row = rows.find(r => r.name === "modules/descriptions/described-inputs:no-thread");
        const program = api.checkSource(build(api, projectOf(row.content))).assembly?.program;
        assert.ok(program);
        assert.equal(api.needsProgramThread(program), true);
        const source = `import { size } from "files";
            type Job = once<() => void> & Send;
            export function make(): Job { return move((): void => { size("a"); }); }`;
        const result = api.checkSource(build(api, projectOf({ ...row.content, source })));
        assert.deepEqual(
            [...result.diagnostics].map(d => d.code),
            ["SEND01"],
        );
    });
}

export function platformContracts(client, compile, whole, range, use) {
    describedThread(client);
    externalOrigins(compile, whole);
    externalFailures(client, compile, whole, range);
    moduleSignatures(client, compile, whole, range, use);
    foreignLinks(client, compile, whole, range);

    test("a damaged installation stops outside application failure", () => {
        const native = "export declare function stop(message: string): never;";
        const entry =
            'import { stop } from "./native.ts"; export function run(): never { return stop("invalid answer"); }';
        const facts = { ...whole, ends: false, reenters: false, inputs: [{ escapes: "no" }] };
        const named = [{ name: "stop", id: "damaged", facts }];
        const program = compile(entry, { native, named });
        assert.equal(client().runtimeRole(program, 0), null);
        assert.equal(client().externalEnds(program, 0), false);
        assert.equal(client().entryFailure(program), false);
        facts.ends = true;
        compile(entry, { native, named, refused: ["EXTERNAL02"] });
    });

    test("adoption consumes a payload and a lease lends it to the caller", () => {
        const native = `export declare class File {}
    export declare class Socket {}
    export declare class Token {}
    export type Payload = File | Socket | Token;
    export declare class Endpoint implements Copy {}
    export declare class Lease {}
    export declare function adopt(file: owned<Payload>): Endpoint;
    export declare function file(lease: Lease): borrow<Payload, lease>;`;
        const entry = `import { adopt, file, Endpoint, Lease, Payload } from "./native.ts";
            export function take(f: owned<Payload>): Endpoint { return adopt(move(f)); }
            export function get(l: Lease): borrow<Payload, l> { return file(l); }`;
        const owner = { category: "owner", release: "platform" };
        const rules = {
            File: owner,
            Socket: owner,
            Token: owner,
            Endpoint: { category: "handle", identity: true },
            adopt: { ...whole, reenters: false, inputs: [{ keeps: true }] },
            Lease: owner,
            file: { ...whole, fails: true, reenters: false, inputs: [{ escapes: "result" }] },
        };
        const named = Object.entries(rules).map(([name, facts]) => ({ name, id: name, facts }));
        compile(entry, { native, named });
        compile(entry.replace("return adopt", "adopt(move(f)); return adopt"), { native, named, refused: ["LOCAL01"] });
        compile(entry, { native: native.replace("owned<Payload>", "Payload"), named, refused: ["EXTERNAL02"] });
        rules.file.inputs[0].escapes = "no";
        compile(entry, { native, named, refused: ["EXTERNAL02"] });
    });
}

export function nativeAddressInputs(client, whole) {
    test("a native reader offers a loan or the exact raw address at the same input", () => {
        const api = client();
        function choose(expression) {
            const project = api.createProject(false);
            api.limitSource(project, 4, 100000, 10000, 100);
            api.limitAnalysis(project, 128, 1000000, 100);
            api.limitEvaluation(project, 1000, 64, 10000);
            const entry = `import { Address } from "./native.ts";
            import { bind, Record } from "sys";
            export function run(p: Address<uint64>, r: Record): void { ${expression}; }`;
            api.beginAutoImports(project, "app", "tsonic.json", 0, 100);
            api.useAmbient(project, "app", "lang:all", "tsonic.json", 0, 8);
            api.addModule(project, "app", "entry.ts", Buffer.from(entry));
            api.addRoot(project, "app", "entry.ts");
            const text =
                "export declare class Address<T extends Plain> implements Copy { cast<U extends Plain>(): Address<U>; }";
            const types = [{ takes: "any" }];
            api.addModule(
                project,
                "app",
                "native.ts",
                Buffer.from(
                    inlineDeclarations(text, [
                        {
                            name: "Address",
                            id: "p",
                            facts: {
                                runtime: "pointer.Pointer",
                                category: "handle",
                                identity: true,
                                types: [{ takes: "any", storage: "absent" }],
                            },
                        },
                        {
                            name: "Address.cast",
                            id: "c",
                            facts: {
                                ...whole,
                                reenters: false,
                                runtime: "pointer.cast",
                                types,
                                receiver: {},
                                inputs: [],
                            },
                        },
                    ]),
                ),
            );
            api.mapModule(project, "app", "sys", "system", "m");
            api.describeModule(project, "system", "m", "sys", "1");
            api.referSource(project, "Local", "app", "native.ts", "Address");
            api.declareType(project, "r", "Record", "sockaddr", "export declare class Record implements Copy, Plain");
            api.stateFact(project, "r", "whole", 0, "category", "value");
            api.declareMember(project, "r.family", "family", "family: uint16;");
            for (const [id, type] of [
                ["loan", "Record"],
                ["raw", "Local<Record>"],
            ]) {
                api.declareItem(
                    project,
                    id,
                    "bind",
                    "bind",
                    "export declare function bind(value: " + type + "): void;",
                );
                stateFacts(api, project, id, {
                    ...whole,
                    reenters: false,
                    requires: { text: "Supply a live record." },
                    inputs: [{ escapes: "no" }],
                });
            }
            const result = api.checkSource(project);
            assert.equal(result.issue, null);
            return result;
        }
        for (const arg of ["r", "p.cast<Record>()"]) {
            const accepted = choose("unsafe(() => bind(" + arg + "))");
            assert.ok(accepted.assembly?.program, JSON.stringify(accepted.diagnostics));
            assert.deepEqual(
                choose("bind(" + arg + ")").diagnostics.map(row => row.code),
                ["UNSAFE01"],
            );
        }
        assert.deepEqual(
            choose("unsafe(() => bind(p))").diagnostics.map(row => row.code),
            ["CALL03"],
        );
    });
}
