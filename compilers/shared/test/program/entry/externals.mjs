import assert from "node:assert/strict";
import { test } from "node:test";

export function pairedTests(client) {
    const facts = 'thread: "any", requires: "nothing", fails: false, reenters: false';
    const declaration = (body = "here", type = "uint32", key = "comptimeBody") =>
        `attr(native({ ${facts}, ${key}: ${body} }), { x: native({ escapes: "no" }) });
     declare function next(x: ${type}): ${type};`;
    const helper = "function here(x: uint32): uint32 { return x + 1; }";

    function check(text, files = {}, refusal = null) {
        const api = client();
        const project = api.createProject(false);
        api.limitSource(project, 12, 100000, 10000, 40);
        api.limitAnalysis(project, 128, 10000000, 1000);
        api.limitEvaluation(project, 100000, 128, 1000000);
        api.beginAutoImports(project, "app", "tsonic.json", 0, 100);
        api.useAmbient(project, "app", "lang:all", "tsonic.json", 0, 8);
        const entry = 'import { attr, native } from "lang:attributes"; import { comptime } from "lang:comptime";\n';
        for (const [name, source] of Object.entries({ "main.ts": entry + text, ...files })) {
            api.addModule(project, "app", name, Buffer.from(source));
        }
        api.addRoot(project, "app", "main.ts");
        const result = api.checkSource(project);
        const evidence = JSON.stringify([result.issue, result.limit, result.diagnostics]);
        assert.equal(result.issue, null, evidence);
        if (refusal) {
            assert.equal(result.assembly, null, evidence);
            assert.ok(
                [...result.diagnostics].some(d => d.code === refusal),
                evidence,
            );
            return null;
        }
        assert.ok(result.assembly?.program, evidence);
        return result.assembly.program;
    }

    test("paired computation preserves runtime identity and keeps private helpers out of the program", () => {
        const program = check(`${declaration()} ${helper}
        export function run(x: uint32): uint32 { return next(x) + comptime(next(2)); }`);
        assert.equal(client().externalCount(program), 1);
        assert.equal(client().instanceCount(program), 1);
    });

    test("paired computation resolves an imported alias through an export before a header needs the result", () => {
        const program = check(
            `import { renamed as here } from "./alias";
        ${declaration()}
        const size: uint32 = next(2);
        export function run(a: owned<uint32[size]>): uint32[3] { return move(a); }`,
            {
                "alias.ts": 'export { calculate as renamed } from "./math";',
                "math.ts":
                    "function inc(x: uint32): uint32 { return x + 1; } export function calculate(x: uint32): uint32 { return inc(x); }",
            },
        );
        assert.equal(client().externalCount(program), 0);
    });

    test("paired computation follows a function value and catches a checked failure", () => {
        const program =
            check(`attr(native({ thread: "any", requires: "nothing", fails: true, reenters: false, comptimeBody: here }));
        declare function read(): uint32;
        function here(): uint32 { throw new Error("failed"); }
        function attempt(f: () => uint32): uint32 { try { return f(); } catch { return 3; } }
        const size: uint32 = attempt(read);
        export function run(a: owned<uint32[size]>): uint32[3] { return move(a); }`);
        assert.equal(client().externalCount(program), 0);
    });

    test("paired computation applies the selected generic arguments under renamed binders", () => {
        check(`attr(native({ ${facts}, types: [{ takes: "any" }], comptimeBody: here }), { x: native({ escapes: "no" }) });
        declare function pass<T extends uint32 | int32>(x: T): T;
        function here<U extends uint32 | int32>(x: U): U { return x; }
        const size: uint32 = pass<uint32>(3);
        export function run(a: owned<uint32[size]>): uint32[3] { return move(a); }`);
    });

    test("paired computation refuses quoted names for both uses and an expression in place of a function", () => {
        for (const [key, value] of [
            ["deviceBody", '"here"'],
            ["comptimeBody", '"here"'],
            ["comptimeBody", "here(1)"],
        ]) {
            check(`${declaration(value, "uint32", key)} ${helper} export function run(): void {}`, {}, "ATTR03");
        }
    });

    test("paired computation checks even unused contracts against ordinary functions", () => {
        for (const invalid of [
            "function here(x: int32): uint32 { return 0; }",
            "function here(x: uint32): int32 { return 0; }",
            "function here(x: mut<uint32>): uint32 { return x; }",
            "function here(x: uint32, y: uint32): uint32 { return x + y; }",
            "async function here(x: uint32): Task<uint32> { return x; }",
            `${helper} function here(x: int32): int32 { return x; }`,
            "",
            `attr(native({ ${facts} }), { x: native({ escapes: "no" }) }); declare function here(x: uint32): uint32;`,
        ]) {
            check(`${declaration()} ${invalid} export function run(): void {}`, {}, "EXTERNAL02");
        }
    });

    test("paired computation propagates an uncaught error at the request", () => {
        check(
            `attr(native({ thread: "any", requires: "nothing", fails: true, reenters: false, comptimeBody: here }));
            declare function read(): uint32;
            function here(): uint32 { throw new Error("failed"); }
            export function run(): uint32 { return comptime(read()); }`,
            {},
            "CONST04",
        );
    });

    test("paired computation cannot execute a native dependency", () => {
        check(
            `${declaration()}
        attr(native({ ${facts} })); declare function read(): uint32;
        function here(x: uint32): uint32 { return x + read(); }
        export function run(): uint32 { return comptime(next(1)); }`,
            {},
            "CONST03",
        );
    });
}

export function hiddenStorageTests(compile) {
    const owner = { category: "owner", release: "platform" };
    const whole = { thread: "any", requires: "nothing", reenters: true };
    const input = { keeps: true, accepts: "native", calls: ["during", "foreign", "later"], escapes: "result" };
    const entry = `import { Builder } from "./native.ts";
        export function run(n: int32): void {
            const a = new Builder();
            move(a).spawn(move((): int32 => n));
            const b = new Builder();
            move(b).spawn(move((): boolean => n !== 0));
        }`;
    const named = storage => [
        { name: "Handle", facts: { ...owner, types: [{ takes: "any", storage }] } },
        { name: "Builder", facts: owner },
        { name: "Builder.constructor", facts: { ...whole, fails: false } },
        { name: "Builder.spawn", facts: { ...whole, fails: true, types: [{ takes: "any" }], inputs: [input] } },
    ];
    const native = `import { Send } from "lang:capabilities";
        export declare class Handle<T> {}
        export declare class Builder {
            constructor();
            spawn<T extends Send>(this: owned<Builder>, f: owned<() => T>): origins<Handle<T>, f>;
        }`;
    for (const storage of ["stored", "pending", "exposed", "absent"]) {
        test("hidden storage and callback result origins for " + storage, () => {
            const held = storage === "stored" || storage === "pending";
            compile(entry, { native, named: named(storage), refused: held ? [] : ["ORIGIN01"] });
        });
    }
    test("hidden storage behind a copied handle does not borrow a factory or its scope", () => {
        const native = "export declare class Address<T> implements Copy {}";
        const named = [
            {
                name: "Address",
                facts: { category: "handle", identity: true, types: [{ takes: "any", storage: "stored" }] },
            },
        ];
        const entry = `import { Address } from "./native.ts";
            class Ticket<T> implements Copy {
                readonly address: Address<T>;
                constructor(address: Address<T>) { this.address = address; }
            }
            function choose<T>(a: Ticket<T>, b: Ticket<T>, first: boolean): Ticket<T> {
                return first ? a : b;
            }
            export function run(a: Address<() => void>, b: Address<() => void>): void {
                const chosen = choose(new Ticket<() => void>(a), new Ticket<() => void>(b), true);
            }`;
        compile(entry, { native, named, refused: [] });
    });
    test("hidden storage follows a nested alias through an opaque container", () => {
        const text = native
            .replace("export declare class Builder", "type Nested<T> = Handle<T>[]; export declare class Builder")
            .replace("origins<Handle<T>", "origins<Nested<T>");
        compile(entry, { native: text, named: named("stored") });
    });
    test("hidden storage loses a loanless scalar argument even under an open method", () => {
        const text = native.replace("origins<Handle<T>", "origins<Handle<uint32>");
        compile(entry, { native: text, named: named("stored"), refused: ["ORIGIN01"] });
    });
}
