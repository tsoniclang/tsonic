import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, Limited, ModuleKey, ProjectLimits, ProjectRoot, Rejected, SourceInput, SourceProject } from "../reader/client.mjs";
import { evaluation, check, generous, good, observe, root, source } from "../fixtures/consumer.ts";

function accepted(text: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Accepted, text);
    return result.program();
}

function denied(text: string, code: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Rejected, text);
    assert.throws(() => result.program());
    const errors = result.diagnostics();
    assert.equal(errors.at(0).code(), code, text);
    return errors;
}

test("module constants publish exact scalar values, not synthetic function entries or fresh literals", () => {
    const program = accepted(`export const limit:uint64 = 18446744073709551615;
const negative: int32 = ((-2147483648))
const tiny:float32 = 1.401298464324817e-45;
const sign:float64 = -0.0;
const title = "a\\u0062";
const absent = null;
const count = limit + 1;
const ok = count === 0 && title === "ab";
const selected: int8 | string = int8(1);
const bounded = int8(127) + 1;
const maybe:int32|null = null;
const chosen = maybe ?? negative;`);
    const { use, child, item, unit } = observe(program);
    assert.equal(program.entries().count(), 1);
    const constant = (position: number) => use(item(position));
    const number = (position: number) => {
        const value = constant(position);
        return [value.constant().kind(), value.constant().high(), value.constant().low()];
    };
    assert.deepEqual(number(0), ["UInt64", 0xffff_ffff, 0xffff_ffff]);
    assert.deepEqual(number(1), ["Int32", 0, 0x8000_0000]);
    assert.deepEqual(number(2), ["Float32", 0, 1]);
    assert.deepEqual(number(3), ["Float64", 0x8000_0000, 0]);
    assert.equal(constant(4).constant().text(), "ab");
    assert.equal(constant(4).constant().kind(), "String");
    assert.equal(constant(5).constant().kind(), "Absence");
    assert.deepEqual(number(6), ["UInt64", 0, 0]);
    assert.equal(constant(7).constant().boolean(), true);
    assert.equal(constant(7).constant().kind(), "Boolean");
    assert.deepEqual(number(8), ["Int8", 0, 1]);
    assert.equal(program.type(constant(8).type()).value().kind(), "Union");
    assert.deepEqual(number(9), ["Int8", 0, 128]);
    assert.deepEqual(number(11), number(1));
    const owner = program.declaration(constant(0).declaration()).value();
    assert.equal(owner.name(), "limit");
    assert.equal(owner.exported(), true);
    assert.equal(owner.definition().same(item(0)), true);
    assert.equal(owner.nameNode().same(child(item(0), 0)), true);
    assert.equal(owner.declaredType().same(constant(0).type()), true);
    assert.equal(unit.node(item(0)).value().kind(), "ModuleConstant");
    assert.equal(constant(0).kind(), "ModuleConstant");
    assert.throws(() => constant(0).entry());
    assert.throws(() => constant(0).literalLow());
    assert.throws(() => constant(5).constant().boolean());
    assert.throws(() => constant(0).constant().text());
    assert.throws(() => constant(7).constant().low());
    const input = use(child(child(item(6), 1), 0));
    assert.equal(input.kind(), "ConstantRead");
    assert.equal(input.declaration().same(constant(0).declaration()), true);
    assert.equal(input.type().same(constant(0).type()), true);
    assert.deepEqual([input.constant().high(), input.constant().low()], [0xffff_ffff, 0xffff_ffff]);
    assert.throws(() => input.constant().text());
});

test("constant binding is independent of order and shadowed reads keep their source owner", () => {
    const program = accepted(`function first():int32{return answer;}
function second(answer:boolean):boolean{return answer;}
function third():string{const answer="local";return answer;}
const answer = twice + 2;
const twice = base * 2;
const base = 20;
const certainty=true;
function fourth():int32{if(certainty)return answer;}`);
    const { use, child, item } = observe(program);
    const expression = (index: number, statement: number) => {
        const body = program.entry(use(item(index)).entry()).value().body();
        return use(child(child(body, statement), 0));
    };
    assert.equal(expression(0, 0).declaration().same(use(item(3)).declaration()), true);
    assert.equal(expression(1, 0).kind(), "ParameterCopy");
    assert.equal(expression(2, 1).kind(), "LocalCopy");
    assert.equal(use(item(3)).constant().low(), 42);
    denied("const x=1; function change():void{x=1;}", "LOCAL02");
    denied("const x=1; function change():void{x+=1;}", "LOCAL02");
    denied("const x=1;function edit(v:mut<int32>):void{}function change():void{edit(x);}", "ACCESS01");
    const mismatch = denied("const x=1;function take(v:int8):void{}function change():void{take(x);}", "CALL03").at(0);
    assert.equal(mismatch.expected(), "Int8");
    assert.equal(mismatch.actual(), "Int32");
    for (const conflict of ["const x=1;const x=2;", "const x=1;function x():void{}",
        "function x():void{}const x=1;", "class x{}const x=1;", "const x=1;class x{}"]) denied(conflict, "BIND01");
    for (const text of ["const missing;", "const missing:int32;", "let wrong=1;", "const x=1 const y=2;"]) {
        assert.equal(check(text + good).kind(), Rejected);
    }
});

function moduleInput(name: string, text: string) {
    return new SourceInput(new ModuleKey("app", name), name + ".ts", "src/" + name + ".ts", new TextEncoder().encode(text));
}

test("re-exporting a constant in a module cycle keeps both immediate source and declaration identity", () => {
    const inputs = [
        source('import { size as bound } from "./relay.js"; export const base=20; const twice=bound*2;' + good),
        moduleInput("relay", 'export { length as size } from "./sizes.js";'),
        moduleInput("sizes", 'import { base } from "./entry.js"; export const length=base+1;'),
    ];
    for (const sources of [inputs, [...inputs].reverse()]) {
        const result = checkSource(new SourceProject(ProjectRoot.application(root()), sources, [], generous));
        assert.equal(result.kind(), Accepted);
        const program = result.program();
        const { use, child, item } = observe(program);
        const imported = program.link(child(item(0), 0)).value();
        assert.equal(program.source(imported.source()).value().key().module(), "relay");
        assert.equal(imported.valueCount(), 1);
        assert.equal(imported.valueCore(), null);
        assert.equal(imported.typeDeclaration(), null);
        assert.throws(() => imported.valueAt(1), RangeError);
        const original = imported.valueAt(0);
        const declaration = program.declaration(original).value();
        assert.equal(declaration.name(), "length");
        assert.equal(program.source(declaration.module()).value().key().module(), "sizes");
        assert.equal(use(child(child(item(2), 1), 0)).declaration().same(original), true);
        assert.equal(use(item(2)).constant().low(), 42);
    }
});

test("a cross-module value cycle retains every qualified read regardless of input order", () => {
    const inputs = [
        source('import { other } from "./owner.js"; export const local:boolean = other;' + good),
        moduleInput("owner", 'import { local } from "./entry.js"; export const other:boolean = local;'),
    ];
    for (const sources of [inputs, [...inputs].reverse()]) {
        const result = checkSource(new SourceProject(ProjectRoot.application(root()), sources, [], generous));
        assert.equal(result.kind(), Rejected);
        const problems = result.diagnostics();
        assert.equal(problems.count(), 1);
        const issue = problems.at(0);
        assert.equal(issue.code(), "CONST02");
        assert.equal(issue.key().module(), "entry");
        assert.equal(issue.related().count(), 2);
        assert.equal(issue.related().at(0).key().module(), "entry");
        assert.equal(issue.related().at(1).key().module(), "owner");
    }
});

test("type-only and missing exports diagnose the original constant, not the local alias", () => {
    for (const [prefix, declaration, cause] of [
        ["type ", "export const visible=1;", "LINK05"],
        ["", "const visible=1;", "LINK03"],
    ] as const) {
        const result = checkSource(new SourceProject(ProjectRoot.application(root()), [
            source("import " + prefix + '{visible as v} from "./owner.js";' + good),
            moduleInput("owner", declaration),
        ], [], generous));
        assert.equal(result.kind(), Rejected);
        const error = result.diagnostics().at(0);
        assert.equal(error.code(), cause);
        assert.equal(error.related().at(0).key().module(), "owner");
        assert.equal(error.related().at(0).span().start(), declaration.indexOf("visible"));
    }
});

test("a demand cycle is not a syntactic reference cycle; failures retain the reached dependency chain", () => {
    const { use, item } = observe(accepted(`const left:boolean = true || right;
const right = left;
const tail:boolean = false && tail;
const choice:int32 = true ? 5 : choice;
const safe = false ? 1 / 0 : 42;
const lazy=true || helper();function helper():boolean{return false;}`));
    assert.equal(use(item(1)).constant().boolean(), true);
    assert.equal(use(item(2)).constant().boolean(), false);
    assert.equal(use(item(3)).constant().low(), 5);
    assert.equal(use(item(4)).constant().low(), 42);
    assert.equal(use(item(5)).constant().boolean(), true);
    for (const [annotation, code] of [["", "CONST01"], [":boolean", "CONST02"]] as const) {
        const text = "const first" + annotation + "=second;const second" + annotation + "=third;const third" + annotation + "=first;";
        const reports = denied(text, code);
        assert.equal(reports.count(), 1);
        const error = reports.at(0);
        assert.equal(error.span().start(), text.indexOf("first"));
        const related = error.related();
        assert.equal(related.count(), 3);
        for (const [index, spelling] of ["second", "third", "first"].entries()) {
            assert.equal(related.at(index).span().start(), text.indexOf("=" + spelling) + 1);
        }
    }
    denied("const stop=false&&missing;", "BIND04");
    denied("const stop=true||1;", "BODY03");
    denied("const stop=true?false:0;", "BODY03");
});

test("faults are required only on executed paths, do not duplicate on references and do not mask independent errors", () => {
    const text = "const first=second;const second=third;const third=7/0;const other=checked(2147483647+1);" +
        "const unknownName=missing;const bad=int32(1.0/0.0);const more=third;";
    const reports = denied(text, "CONST04");
    assert.equal(reports.count(), 4);
    assert.equal(reports.at(0).actual(), "ZeroDivisor");
    assert.equal(reports.at(0).related().count(), 3);
    assert.equal(reports.at(0).related().at(2).span().start(), text.indexOf("7/0"));
    assert.equal(reports.at(1).actual(), "Overflow");
    assert.equal(reports.at(2).code(), "BIND04");
    assert.equal(reports.at(3).actual(), "ConversionRange");
    accepted("function runtime():int32{return 7/0;}");
    denied("const q: int32 = false;", "BODY02");
    denied("const q = main();", "LOCAL03");
    denied("const q = main;", "CONST03");
    const aliases = denied("const x: int32 = missing;const y=x;const z=y;const w=absent;", "BIND04");
    assert.equal(aliases.count(), 2);
});

test("module constants participate in the same static shift rule as immutable local expressions", () => {
    for (const text of [
        "const count:uint32=32;function demo(n:int32):int32{return n<<count;}",
        "const shifted = 1 << amount;const amount:uint32 = 16+16;",
        "const test = false ? 1 << count : 0;const count:uint32 = 32;",
        "const test = 1 << (true ? uint32(32):uint32(0));",
    ]) {
        const errors = denied(text, "NUM04");
        assert.equal(errors.count(), 1);
        assert.equal(errors.at(0).actual(), 32);
    }
    accepted("const n:uint32=31; const shifted=1<<n;");
    for (const count of ["other()", "(true ? uint32(32):other())"]) {
        const errors = denied("const test = 1 << " + count + ";function other():uint32{return 32;}", "CONST04");
        assert.equal(errors.count(), 1);
        assert.equal(errors.at(0).actual(), "ShiftRange");
    }
});

test("the declaration context never spends an instance and constant evaluation observes exact work and diagnostic cuts", () => {
    const run = (text: string, work: number, diagnostics: number) => check(text,
        new ProjectLimits(1, text.length, 100, diagnostics, 100, work, 1, evaluation));
    for (const [text, expected] of [
        ["const answer=more+1; const more=41;" + good, Accepted],
        ["const x:boolean=y;const y:boolean=x;" + good, Rejected],
    ] as const) {
        let closed = false;
        const charges = new Set<string>();
        for (let work = 0; work < 400; work += 1) {
            const result = run(text, work, 1);
            if (result.kind() === expected) {
                closed = true;
                break;
            }
            assert.equal(result.kind(), Limited);
            assert.equal(result.limit().dimension(), "work");
            assert.throws(() => result.program());
            charges.add(result.limit().site().operation());
        }
        assert.equal(closed, true);
        assert.ok(charges.has("constant"));
    }
    const result = run("const value:boolean=value;" + good, 1000, 0);
    assert.equal(result.kind(), Limited);
    assert.equal(result.limit().site().operation(), "CONST02");
    assert.throws(() => result.program());
});

test("a deep forward chain shares actual initializer values and uses no native recursion", () => {
    const chain = Array.from({length: 5000}, (_, index) => "const item" + index + "=item" + (index + 1) + "+1;");
    const { item, use } = observe(accepted(chain.join("") + "const item5000=1;"));
    assert.equal(use(item(0)).constant().low(), 5001);
});
