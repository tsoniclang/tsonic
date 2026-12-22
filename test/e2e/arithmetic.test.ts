import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, type CheckedUse, Limited, type NodeRef, type NumericOperator, ProjectLimits, Rejected } from "../reader/client.mjs";
import { evaluation, check, good } from "../fixtures/consumer.ts";

function inspect(input: string, position = 0) {
    const result = check(input + good);
    assert.equal(result.kind(), Accepted, input.slice(0, 120));
    const program = result.program();
    const entry = program.entry(program.entries().at(position)).value();
    const unit = program.source(program.root().module()).value();
    const child = (node: NodeRef, slot: number) => unit.node(node).value().children().at(slot);
    const use = (node: NodeRef) => program.use(node, entry.context()).value();
    const inputAt = (operation: CheckedUse, slot: number) => use(child(operation.node(), slot));
    const expression = (slot = 0) => use(child(child(entry.body(), slot), 0));
    return { program, entry, unit, expression, inputAt, child };
}

function rejected(input: string, code: string) {
    const result = check(input + good);
    assert.equal(result.kind(), Rejected, input);
    const issues = result.diagnostics();
    assert.equal(issues.count(), 1, input);
    const issue = issues.at(0);
    assert.equal(issue.code(), code, input);
    assert.throws(() => result.program());
    return issue;
}

test("integer and floating operators select one numeric domain and a separate result, never an implicit promotion", () => {
    const arithmetic: [string, NumericOperator][] = [["+", "Add"], ["-", "Subtract"], ["*", "Multiply"],
        ["/", "Divide"], ["%", "Remainder"]];
    const bits: [string, NumericOperator][] = [["&", "BitAnd"], ["|", "BitOr"], ["^", "BitXor"]];
    const comparisons: [string, NumericOperator][] = [["<", "Less"], ["<=", "LessEqual"], [">", "Greater"], [">=", "GreaterEqual"]];
    for (const type of ["int8", "uint8", "int16", "uint16", "int32", "uint32", "int64", "uint64", "float32", "float64"]) {
        const float = type.startsWith("float");
        for (const [token, operator] of [...arithmetic, ...bits, ...comparisons]) {
            const bitwise = bits.some(pair => pair[0] === token);
            const compared = comparisons.some(pair => pair[0] === token);
            const resultType = compared ? "boolean" : type;
            const source = "function pair(value:" + type + "):" + resultType + "{return 2 " + token + " value;}";
            if (float && bitwise) {
                rejected(source, "BODY03");
                continue;
            }
            const { program, expression, inputAt } = inspect(source);
            const use = expression();
            assert.equal(use.kind(), "Arithmetic");
            assert.equal(use.operator(), operator);
            assert.equal(use.operandDomain().toLowerCase(), type);
            assert.equal(program.type(use.type()).value().kind().toLowerCase(), resultType);
            assert.equal(use.arithmeticPolicy(), float ? "IEEE" : (bitwise || compared) ? "Exact" : "Wrapping");
            assert.equal(inputAt(use, 0).kind(), "Numeric");
            assert.equal(inputAt(use, 0).type().same(inputAt(use, 1).type()), true);
            assert.equal(inputAt(use, 1).kind(), "ParameterRead");
            assert.throws(() => inputAt(use, 0).operator());
        }
    }
    rejected("function wrong(input:int8):int32{return input + int32(1);}", "BODY03");
    rejected("function wrong(input:int8):int32{return input + 1;}", "BODY02");
    rejected('function wrong():string{return "a" + "b";}', "BODY03");
    rejected("function wrong():float32{return ~1.0;}", "BODY03");
    rejected("function wrong():boolean{return 1 < 2 < 3;}", "BODY03");
});

test("precedence preserves ordered operands, prefix and call binding, grouped arithmetic and left association", () => {
    const sample = inspect("function calc(input:int16):int16{return ~input | 1 ^ 2 & 3 << 4 + 5 * 6 / 7 % 8;}");
    const { inputAt } = sample;
    const or = sample.expression();
    assert.equal(or.operator(), "BitOr");
    assert.equal(inputAt(or, 0).operator(), "Complement");
    const xor = inputAt(or, 1);
    assert.equal(xor.operator(), "BitXor");
    const and = inputAt(xor, 1);
    assert.equal(and.operator(), "BitAnd");
    const left = inputAt(and, 1);
    assert.equal(left.operator(), "ShiftLeft");
    assert.equal(left.operandDomain(), "Int16");
    const add = inputAt(left, 1);
    assert.equal(add.operandDomain(), "UInt32");
    assert.equal(add.operator(), "Add");
    const remainder = inputAt(add, 1);
    assert.equal(remainder.operator(), "Remainder");
    const divide = inputAt(remainder, 0);
    assert.equal(divide.operator(), "Divide");
    assert.equal(inputAt(divide, 0).operator(), "Multiply");
    const sign = inspect("function calc():int8{return -int8(7) - 4 - 1;}");
    const chain = sign.inputAt(sign.expression(), 0);
    assert.equal(chain.operator(), "Subtract");
    assert.equal(sign.inputAt(chain, 0).operator(), "Negate");
    const grouped = inspect("function calc():float32{return (16777216 + 1) - 16777216;}");
    assert.equal(grouped.inputAt(grouped.inputAt(grouped.expression(), 0), 0).operandDomain(), "Float32");
});

test("a unique formal supplies literal arithmetic context, but cannot coerce an established result", () => {
    const definitions = "function take(value:int8):void{} function demo(cb:(item:int8)=>void):void{";
    const sample = inspect(definitions + "take(1+2);cb(1+2);take(checked(1+2));}", 1);
    const direct = sample.inputAt(sample.expression(), 1);
    const callback = sample.inputAt(sample.expression(1), 1);
    assert.equal(direct.operandDomain(), "Int8");
    assert.equal(callback.operandDomain(), "Int8");
    const checked = sample.inputAt(sample.inputAt(sample.expression(2), 1), 1);
    assert.equal(checked.operandDomain(), "Int8");
    assert.equal(checked.arithmeticPolicy(), "Checked");
    rejected(definitions + "take(int32(1)+2);}", "CALL03");
    rejected("function wrong():boolean{return 1;}", "BODY02");
    rejected("function wrong():boolean{return !1;}", "BODY03");
});

test("adjacent angles compose only in infix position, keeping generic closers separate", () => {
    const source = "type Box<T> = T;function shift(input:Box<Box<int8>>):int8{return input>>1;}";
    const sample = inspect(source, 0);
    const operation = sample.expression();
    assert.equal(operation.operator(), "ShiftRight");
    assert.equal(operation.operandDomain(), "Int8");
    const count = sample.inputAt(operation, 1);
    assert.equal(sample.program.type(count.type()).value().kind(), "UInt32");
    const span = sample.unit.node(operation.node()).value().span();
    assert.equal(sample.unit.text().slice(span.start(), span.end()), "input>>1");
    for (const invalid of ["input > > 1", "input < /* gap */ < 2", "input >>> 3", "input > = 1"]) {
        assert.equal(check("function part(input:int8):int8{return " + invalid + ";}" + good).kind(), Rejected);
    }
    rejected("function part(input:int8):int8{return input >> int8(1);}", "BODY03");
});

test("overflow scope uses core identity, applies to arguments, and never reaches into a callee", () => {
    const body = 'import {checked as protect} from "tsonic/core";' +
        "function inc(value:int8):int8{return value+1;}" +
        "function use(value:int16):int8{return (protect)(inc(int8(value - 1)) + 2);}";
    const consumer = inspect(body, 1);
    const region = consumer.expression();
    assert.equal(region.kind(), "CheckOverflow");
    const role = region.core();
    assert.ok(role);
    const target = consumer.inputAt(consumer.inputAt(region, 0), 0);
    assert.equal(target.kind(), "OverflowTarget");
    assert.equal(target.core()?.same(role), true);
    const core = consumer.program.core(role).value();
    assert.equal(core.kind(), "OverflowScope");
    assert.equal(core.name(), "checked");
    assert.throws(() => core.domain());
    const edge = consumer.program.link(consumer.child(consumer.child(consumer.unit.root(), 0), 0)).value();
    assert.equal(edge.valueCore()?.same(role), true);
    assert.equal(edge.typeCore(), null);
    const add = consumer.inputAt(region, 1);
    assert.equal(add.arithmeticPolicy(), "Checked");
    const call = consumer.inputAt(add, 0);
    assert.equal(call.kind(), "SourceCall");
    const conversion = consumer.inputAt(call, 1);
    assert.equal(conversion.kind(), "Convert");
    assert.equal(conversion.arithmeticPolicy(), "Checked");
    assert.equal(consumer.inputAt(conversion, 1).arithmeticPolicy(), "Checked");
    assert.equal(inspect(body).expression().arithmeticPolicy(), "Wrapping");
    const masked = inspect("function checked(input:int8):int8{return input;} function use(n:int8):int8{return checked(n+1);}", 1);
    assert.equal(masked.expression().kind(), "SourceCall");
    assert.equal(masked.inputAt(masked.expression(), 1).arithmeticPolicy(), "Wrapping");
    rejected('import type { checked } from "tsonic/core";', "LINK05");
    rejected("function test(item:checked):void{}", "BIND02");
    rejected("function test():void{checked(1);}", "NUM03");
    rejected("function test():void{checked(1.0 + 2.0);}", "NUM03");
    rejected("function test():void{checked(1 === 1);}", "NUM03");
    rejected("function test():void{checked();}", "CALL02");
    rejected("function test():void{checked(1+1,2);}", "CALL02");
});

function shift(count: string) {
    return "function sample(input:int32):int32{return input << " + count + ";}";
}

test("only established constant counts cause static rejection; known faults remain runtime faults", () => {
    rejected(shift("true ? 32 : (1 / 0)"), "BODY03");
    for (const text of ["32", "16+16", "((8<<2))", "uint32(32.9)", "(true ? 32 : (1 / 0))",
        "((0.0/0.0 !== 0.0/0.0) ? 32 : 0)", "((-0.0 === 0.0) ? 32 : 0)", "(false && (1/0 === 1) ? 0 : 32)",
        "uint32(uint64(4294967328))", "checked(uint32(int64(32)))"]) {
        const input = shift(text);
        const issue = rejected(input, "NUM04");
        assert.equal(issue.expected(), 31);
        assert.equal(issue.actual(), 32);
        assert.equal(input.slice(issue.span().start(), issue.span().end()), text);
        assert.equal(issue.related().at(0).span().start(), input.indexOf("input <<"));
    }
    for (const text of ["31", "1/0", "(false ? (1/0) : 1)", "uint32(1.0/0.0)",
        "checked(uint32(int64(-1)))", "checked(uint32(4294967295) + 1)"]) {
        assert.equal(check(shift(text) + good).kind(), Accepted, text);
    }
    const helper = "function count():uint32{return 32;}";
    for (const ordinary of ["count()", "(true ? 32 : count())", "count() + 32", "(false ? count() : 32)"]) {
        assert.equal(check(helper + shift(ordinary) + good).kind(), Accepted, ordinary);
    }
    rejected(shift("-1"), "NUM01");
    rejected(shift("0xffffffff"), "NUM04");
});

test("all count-work cuts stop publication and nested static requests share their answers without recursion", () => {
    const text = shift("1 + 2") + good;
    const times: number[] = [];
    for (let work = 0; work < 300; work += 1) {
        const result = check(text, new ProjectLimits(1, text.length, 200, 1, 20, work, 0xffff_ffff, evaluation));
        if (result.kind() === Accepted) break;
        assert.equal(result.kind(), Limited);
        const site = result.limit().site();
        if (site.operation() === "constant") times.push(site.span()?.start() ?? -1);
        assert.throws(() => result.program());
    }
    assert.deepEqual(times, [text.indexOf("1 +"), text.indexOf("1 +"), text.indexOf("2;")]);
    const depth = 1500;
    const deep = shift("0 << (".repeat(depth) + "1" + ")".repeat(depth)) + good;
    const limit = new ProjectLimits(1, deep.length, depth * 4, 0, depth * 3, depth * 30, 0xffff_ffff, evaluation);
    assert.equal(check(deep, limit).kind(), Accepted);
});
