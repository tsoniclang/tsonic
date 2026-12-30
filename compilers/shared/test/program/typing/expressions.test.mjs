import assert from "node:assert/strict";
import { before, test } from "node:test";
import { current } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";
import { compileClient } from "../build.mjs";

let check, routine, constructorBody, describe;
before(async () => {
    const client = await compileClient("test/program/typing/expressions.tsonic.ts");
    describe = (type, work, extra = "") => client.descriptionFits(Buffer.from("type T = " + type + ";" + extra), work);
    constructorBody = (field, body) =>
        client.expression(
            Buffer.from("class Box { " + field + " constructor(i: mut<int32>, flag:boolean) { " + body + " } }"),
        );
    routine = (body, result = "int32", parameters = "") =>
        client.expression(Buffer.from("export function run(" + parameters + "): " + result + " {" + body + "}"));
    check = (result, value, declarations = "") =>
        client.expression(
            Buffer.from(declarations + "export function run(): " + result + " { return " + value + "; }"),
        );
});

test("a numeric peer fixes the literal on either side and a shift checks the width", () => {
    assert.equal(check("int8", "1 + int8(2)"), "Int8");
    assert.equal(check("int8", "int8(2) + 1"), "Int8");
    assert.equal(check("int8", "int8(1) << 7"), "Int8");
    assert.equal(check("int8", "int8(1) << 8"), "NUM04");
    assert.equal(check("int8", "int8(1) << uint32(8)"), "NUM04");
    assert.equal(check("int8", "int8(1) + int16(2)"), "BODY03");
});

test("a decisive right operand cannot give a shift width through a fault on the left", () => {
    const width = test => routine(`const k: uint32 = (${test}) ? 32 : 33; return x << k;`, "int32", "x: int32");
    assert.equal(width("1 / 0 === 0 || true"), "Int32");
    assert.equal(width("1 / 0 === 0 && false"), "Int32");
    assert.equal(width("true || 1 / 0 === 0"), "NUM04");
    assert.equal(width("false && 1 / 0 === 0"), "NUM04");
});

test("known tests retain comparison, negation, conditional choice and string meaning", () => {
    assert.equal(check("boolean", "1 < 2"), "true");
    assert.equal(check("boolean", "!false"), "true");
    assert.equal(check("boolean", "false || true"), "true");
    assert.equal(check("boolean", '("word" === "word") ? true : false'), "true");
    assert.equal(check("boolean", "true ? true : 1"), "BODY03");
});

test("the chosen function supplies input and result types", () => {
    const declaration = "function widen(x: int8): int16 { return int16(x); }\n";
    assert.equal(check("int16", "widen(127)", declaration), "Int16");
    assert.equal(check("int16", "widen()", declaration), "CALL02");
    assert.equal(check("int16", "widen(128)", declaration), "CALL03");
    assert.equal(check("int16", "widen(true)", declaration), "CALL03");
});

test("ordinary functions can use the names checked and copy", () => {
    for (const name of ["checked", "copy"]) {
        assert.equal(check("int32", name + "(1 + 2)"), "BIND04");
        const user = `function ${name}(n: int32): int16 { return int16(n); }`;
        assert.equal(check("int16", name + "(1 + 2)", user), "Int16");
    }
});

test("a flat chain does not use the host stack for typing", () => {
    assert.equal(check("int32", "1" + " + 1".repeat(10000)), "Int32");
});

test("bindings have identities through shadowing, assignment and parameters", () => {
    assert.equal(routine("let n: int32; n = 1; n += 2; return n;"), "Int32");
    assert.equal(routine("const x = true; { let x = false; x = !x; } return x;", "boolean"), "true");
    assert.equal(routine("const n = 1; n = 2; return n;"), "LOCAL02");
    assert.equal(routine("return x;", "int32", "x: int32"), "Int32");
    assert.equal(routine("x = 1; return x;", "int32", "x: int32"), "ACCESS01");
    assert.equal(routine("let x: int8 = 1; x <<= 8; return x;", "int8"), "NUM04");
});

test("a declaration without a value has a lexical identity and unknown uses have a diagnostic", () => {
    assert.equal(routine("let x: int32; let x: int32; return 0;"), "BIND01");
    assert.equal(routine("return missing;"), "BIND04");
    assert.equal(routine("missing = 1; return 0;"), "BIND04");
    assert.equal(routine("return missing();"), "BIND04");
});

test("fallthrough follows only live paths, while both arms are checked", () => {
    assert.equal(routine(""), "BODY01");
    assert.equal(routine("", "void"), "ok");
    assert.equal(routine("return;"), "BODY02");
    assert.equal(routine("return 1;", "void"), "BODY02");
    assert.equal(routine("if (flag) return 1;", "int32", "flag: boolean"), "BODY01");
    assert.equal(routine("if (flag) return 1; else return 2;", "int32", "flag: boolean"), "ok");
    assert.equal(routine("const yes = true; if (yes) return 1;"), "ok");
    assert.equal(routine("if (true) return 1; else return false;"), "BODY02");
    assert.equal(routine("if (1) return 1; return 2;"), "BODY03");
});

test("only a reachable break of this loop can end an unconditional loop", () => {
    assert.equal(routine("break;"), "LOOP01");
    assert.equal(routine("continue;"), "LOOP01");
    assert.equal(routine("while (true) { if (false) break; continue; }"), "ok");
    assert.equal(routine("while (false) { return 1; }"), "BODY01");
    assert.equal(routine("for (;;) { while (true) { break; } }"), "ok");
    assert.equal(routine("for (;;) { if (true) break; }"), "BODY01");
    assert.equal(routine("for (let i = 0; i < 3; i += 1) { continue; } return 1;"), "Int32");
    assert.equal(routine("let i = 0; for (i = 1; true; i += 1) { continue; }"), "ok");
});

test("verification sees exact reads and the continuing edges of lowered source", () => {
    assert.equal(routine("let y: int32; return y;"), "LOCAL01");
    assert.equal(routine("let y: int32; return y + y;"), "two findings");
    assert.equal(routine("let y: int32; y += 1; return 0;"), "LOCAL01");
    assert.equal(routine("let y: int32; if (flag) y = 1; return y;", "int32", "flag:boolean"), "LOCAL01");
    assert.equal(routine("let y: int32; if (flag) y = 1; else return 2; return y;", "int32", "flag:boolean"), "Int32");
    assert.equal(routine("let y: int32; for (;;) { y = 1; break; } return y;"), "Int32");
    assert.equal(routine("let y: int32; for (;; y += 1) { break; } return 0;"), "Int32");
    assert.equal(routine("let y: int32; for (;; y += 1) { continue; }"), "LOCAL01");
    assert.equal(routine("let y: boolean; return false && y;", "boolean"), "false");
    assert.equal(routine("let y: int32; return true ? 1 : y;"), "Int32");
});

test("direct calls accept a literal, a named place or a computed input", () => {
    const widen = "function widen(x: int8): int16 { return int16(x); }\n";
    assert.equal(check("int16", "widen(1)", widen), "Int16");
    assert.equal(check("int16", "widen(int8(1) + 2)", widen), "Int16");
    assert.equal(routine("if (flag) return x + y; return y + x;", "int32", "x:int32, y:int32, flag:boolean"), "Int32");
    assert.equal(routine("return run(x);", "int32", "x: int32"), "Int32");
    assert.equal(routine("let y: int32; return run(y);", "int32", "x: int32"), "LOCAL01");
});

test("method receivers and constructor parameters have distinct input positions", () => {
    const box =
        "class Box { n:int32; constructor(i:int32){this.n=i;} " +
        "get():int32{return this.n;} add(this:mut<Box>, x:int32):void{this.n+=x;} " +
        "static zero():int32{return 0;} } ";
    assert.equal(check("int32", "new Box(3).n", box), "Int32");
    assert.equal(check("int32", "new Box(3).get()", box), "Int32");
    assert.equal(check("int32", "Box.zero()", box), "Int32");
    assert.equal(check("int32", "new Box().get()", box), "CALL02");
    assert.equal(check("int32", "new Box(true).n", box), "CALL03");
    assert.equal(check("int32", "new Box(1).missing", box), "FIELD04");
    assert.equal(check("int32", "new Box(1).get", box), "BODY05");
    assert.equal(check("void", "new Box(1).add(3)", box), "ACCESS01");
});

test("moving a whole const, a field, and a loan require different grants", () => {
    const box = "class Box { n:int32; constructor(){this.n=1;} } ";
    const run = (body, type) => check(type, body, box);
    assert.equal(run("move(new Box())", "Box"), "MOVE01");
    assert.equal(run("new Box().clone()", "Box"), "CAP04");
    assert.equal(routine("const x=1; return move(x);"), "Int32");
    assert.equal(routine("return move(x);", "int32", "x:int32"), "MOVE01");
    assert.equal(routine("return x.clone();", "int32", "x:int32"), "Int32");
    assert.equal(routine("return move(x);", "int32", "x:owned<int32>"), "Int32");
});

test("a direct field installation follows only paths that reach the store", () => {
    for (const [field, code] of [
        ["readonly a:int32;", "FIELD06"],
        ["a:mut<int32>;", "LOAN01"],
    ]) {
        assert.equal(constructorBody(field, "if(flag) this.a=i; this.a=i;"), code);
        assert.equal(constructorBody(field, "while(flag) { this.a=i; continue; } this.a=i;"), code);
        assert.equal(constructorBody(field, "while(flag) { this.a=i; } this.a=i;"), code);
        assert.equal(constructorBody(field, "if(flag) this.a=i; else this.a=i;"), "ok");
        assert.equal(constructorBody(field, "if(flag) { this.a=i; return; } this.a=i;"), "ok");
        assert.equal(constructorBody(field, "while(true) { this.a=i; break; }"), "ok");
    }
});

test("a description pays per position and visits equal types once", () => {
    for (const [type, work, extra] of [
        ["int32", 1],
        ["int32[]", 3],
        ["int32[0]", 3],
        ["Pair", 4, "class Pair { a: int32; b: int32; constructor() { this.a = 1; this.b = 2; } }"],
        ["{a: int32, b: int32}", 4],
        ["{a: int32[], b: int32[]}", 6],
        // Three types, two arms, preparation of the union and both arms, one comparison.
        ["int32 | string", 9],
    ]) {
        assert.equal(describe(type, work, extra), true, type);
        assert.equal(describe(type, work - 1, extra), false, type);
    }
});

test("ordinary integer constants must fit even in an inactive arm", () => {
    for (const value of ["int8(127) + 1", "int8(-128) - 1", "int8(-128) * -1", "-int8(-128)", "int8(2) ** 7"]) {
        assert.equal(check("int8", value), "CONST03", value);
        assert.equal(check("int8", "true ? int8(1) : (" + value + ")"), "CONST03", value);
    }
    assert.equal(check("int8", "int8(-2) ** 7"), "Int8");
    assert.equal(routine("return x + 1;", "int8", "x:int8"), "Int8");
});

function selectedArm(condition, type) {
    const source = `function f<T extends int8 | int16>(): T {
        const x: T = 127;
        return ${condition} ? x : x + 1;
    }
    export function run(): ${type} { return f<${type}>(); }`;
    const result = current.check(projectOf({ source, library: true, ambient: { app: ["lang:all"] } }));
    return { source, result };
}

test("an erased dependent addition has no overflow check in that instance", () => {
    assert.deepEqual(selectedArm(true, "int8").result, { accepted: ["run"] });
});

test("a retained dependent addition must fit the selected width", () => {
    const { source, result } = selectedArm(false, "int8");
    assert.equal(result.refused.length, 1);
    const [issue] = result.refused;
    assert.equal(issue.code, "CONST03");
    assert.equal(source.slice(issue.start, issue.end), "x + 1");
    assert.deepEqual(selectedArm(false, "int16").result, { accepted: ["run"] });
});

test("a static numeric comparison chooses an arm before checking dependent arithmetic", () => {
    function checked(guard, n) {
        const source = `function f<N extends comptime<uint32>>(): uint32 {
            const small = ${guard};
            return small ? 0 : N - 1;
        }
        export function run(): uint32 { return f<${n}>(); }`;
        return current.check(projectOf({ source, library: true, ambient: { app: ["lang:all"] } }));
    }
    for (const guard of ["N === 0", "0 >= N", "N < 1", "N + 1 === 1", "!(N !== 0)"]) {
        assert.deepEqual(checked(guard, 0), { accepted: ["run"] }, guard);
        assert.deepEqual(checked(guard, 2), { accepted: ["run"] }, guard);
    }
    assert.equal(checked("N > 0", 0).refused[0].code, "CONST03");
});

test("wrapping arithmetic infers a literal from either peer and requires an integer", () => {
    const declaration = 'import { wrappingAdd as sum, wrappingPower as pow } from "lang:arithmetic";';
    assert.equal(check("uint8", "sum(1,uint8(255))", declaration), "UInt8");
    assert.equal(check("uint8", "sum<uint8>(255,1)", declaration), "UInt8");
    assert.equal(check("uint8", "pow(uint8(2),uint32(300))", declaration), "UInt8");
    assert.equal(check("uint8", "pow(uint8(2),int8(1))", declaration), "BODY03");
    assert.equal(check("float64", "sum(float64(1),float64(2))", declaration), "BODY03");
});
