import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "@tsonic/javascript";
import { prepared } from "../../build/project.mjs";
import { compile, exercise, text } from "../support/project.mjs";

const source = `
export function identity(c: char): char { return c; }
export function spelling(c: char): string { return \`\${c}\${char("😀")}\${c.code}\`; }
export function zero(): char { const a = new char[2](); return a[1]; }
export function last(): char { return char("😀"); }
export function byte(c: char): uint8 { return c.code8; }
export function unit(c: char): uint16 { return c.code16; }
export function scalar(c: char): uint32 { return c.code; }
export function label(c: char): int32 {
    switch (c) {
        case char(","): return 1;
        case char("😀"): return 2;
        default: return 3;
    }
}
export function before(c: char, d: char): boolean { return c < d; }
export function collect(value: string): uint32[] {
    let result: uint32[] = [];
    for (const c of value) {
        if (c === char(",")) continue;
        result.push(c.code);
    }
    return move(result);
}
export function cleanup(value: string): uint32 {
    let result: uint32 = 0;
    for (const c of value) {
        try { result += uint32(c.code8); }
        catch (error) { result += 1000; }
        finally { result += 1; }
    }
    return result;
}
`;

test("default characters are numbers and a text step consumes one scalar", () => {
    const names = [
        "identity",
        "spelling",
        "zero",
        "last",
        "byte",
        "unit",
        "scalar",
        "label",
        "before",
        "collect",
        "cleanup",
    ];
    const program = compile({ "main.ts": source }, { names });
    const declaration = text(program, program.manifest.exports.find(e => e.name === "identity").types);
    assert.match(declaration, /declare function identity\(c: number\): number;/);
    exercise(
        program,
        `
        assert.equal(api.zero(), 0);
        assert.equal(api.last(), 0x1f600);
        assert.equal(api.identity(0x10ffff), 0x10ffff);
        assert.equal(api.spelling(98), "b😀98");
        assert.equal(api.spelling(0x1f600), "😀😀128512");
        assert.equal(api.scalar(0x10ffff), 0x10ffff);
        assert.equal(api.byte(127), 127);
        assert.equal(api.unit(65535), 65535);
        assert.throws(() => api.byte(128), { category: "ConversionRange" });
        assert.throws(() => api.unit(65536), { category: "ConversionRange" });
        assert.equal(api.label(44), 1);
        assert.equal(api.label(0x1f600), 2);
        assert.equal(api.label(0xffff), 3);
        assert.equal(api.before(0xffff, 0x10000), true);
        assert.deepEqual(api.collect(""), []);
        assert.deepEqual(api.collect("A,😀,界"), [65, 0x1f600, 0x754c]);
        assert.equal(api.cleanup("A😀B"), 1134);
    `,
    );
});

test("autoImport can replace every default, including with an empty list", () => {
    const settings = { autoImport: [] },
        names = ["size"];
    const body = "export function size(c: char): uint32 { return c.code; }";
    compile({ "main.ts": body }, { settings, names, reject: /BIND02/ });
    const imports = 'import { char } from "lang:basics"; import { uint32 } from "lang:numbers"; ';
    exercise(compile({ "main.ts": imports + body }, { settings, names }), "assert.equal(api.size(64), 64);");
    compile({ "main.ts": body }, { settings: { autoImport: ["lang:numbers"] }, names, reject: /BIND02/ });
});

test("known width failures belong to the shared checker", () => {
    compile(
        { "main.ts": 'export function bad(): uint16 { return char("😀").code16; }' },
        { names: ["bad"], reject: /TEXT01/ },
    );
});

test("only an explicit JavaScript input can supply an operation", () => {
    const files = {
        "main.ts": 'import { twice } from "./calc.js"; export function run(): float64 { return twice(21); }',
        "calc.d.ts": "export declare function twice(n: number): number;",
        "calc.js": "export function twice(n) { return n * 2; }",
        "main.mjs": 'throw new Error("unused");',
    };
    exercise(compile(files, { names: ["run"] }), "assert.equal(api.run(), 42);");
    compile(
        {
            "main.ts": `import { attr, native } from "lang:attributes";
attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }));
declare function value(): int32;
export function run(): int32 { return value(); }`,
            "main.mjs": "export function value() { return 42; }",
        },
        { names: ["run"], reject: /JS_PROVIDER value has no JavaScript provider/ },
    );
});

const { describe } = await import(new URL("statements.mjs", import.meta.resolve("@tsonic/host/build")));
for (const method of ["constructor", "save"]) {
    test("the writer refuses a library marker on the written input of " + method, () => {
        const project = api.createProject(false);
        api.limitSource(project, 16, 100000, 10000, 20);
        api.limitAnalysis(project, 128, 10000000, 1000);
        api.limitEvaluation(project, 1000000, 128, 8000000);
        const body = `import { attr } from "lang:attributes";
import { Body } from "web";
attr({${method}: {x: Body()}});
class Controller {
    constructor(x: string) {}
    save(this: mut<Controller>, x: string): void {}
}
export function run(): void { let c = new Controller("a"); c.save("b"); }`;
        api.addModule(project, "app", "main.ts", Buffer.from(body));
        api.addRoot(project, "app", "main.ts");
        api.mapModule(project, "app", "web", "lib", "web");
        describe(api, project, {
            instance: "lib",
            module: "web",
            native: "web",
            content: "1",
            items: [
                {
                    id: "web.Body",
                    name: "Body",
                    text: "export declare function Body(): void;",
                    facts: { markerSite: ["parameter"] },
                },
            ],
        });
        const checked = api.checkSource(project);
        assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
        const choices = api.createChoices();
        api.selectEntry(choices, 0);
        const request = prepared(api, checked.assembly, choices);
        const { diagnostic, project: emitted } = api.emitJavaScript(request, api.createOptions(false));
        assert.equal(emitted, null);
        assert.equal(diagnostic.code, "JS_ATTR");
        assert.equal(diagnostic.site.start, body.indexOf("Body()"));
    });
}
