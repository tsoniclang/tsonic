import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, type CheckedUse, Limited, type NodeRef, ProjectLimits, Rejected } from "../reader/client.mjs";
import { evaluation, check, good } from "../fixtures/consumer.ts";

function inspect(text: string, index = 0) {
    const result = check(text + good);
    assert.equal(result.kind(), Accepted, text.slice(0, 90));
    const program = result.program();
    const unit = program.source(program.root().module()).value();
    const entry = program.entry(program.entries().at(index)).value();
    const child = (node: NodeRef, slot = 0) => unit.node(node).value().children().at(slot);
    const use = (node: NodeRef) => program.use(node, entry.context()).value();
    const domain = (operation: CheckedUse) => program.type(operation.type()).value().kind();
    const expression = (slot = 0) => use(child(child(entry.body(), slot)));
    return { program, unit, use, domain, expression, child };
}

function bits(use: CheckedUse): bigint {
    assert.equal(use.kind(), "Numeric");
    return (BigInt(use.literalHigh()) << 32n) | BigInt(use.literalLow());
}

function returned(type: string, spelling: string): string {
    return "function value():" + type + "{return " + spelling + ";}";
}

function pattern(type: string, spelling: string): bigint {
    const { unit, expression, domain, use, child } = inspect(returned(type, spelling));
    let current = expression();
    while (current.kind() === "LiteralSign" || current.kind() === "Group") {
        assert.throws(() => current.literalHigh());
        assert.equal(domain(current).toLowerCase(), type);
        current = use(child(current.node()));
    }
    const span = unit.node(current.node()).value().span();
    assert.equal(unit.text().slice(span.start(), span.end()), spelling.replace(/[()]/g, "").replace(/^[+-]/, ""));
    assert.equal(domain(current).toLowerCase(), type);
    return bits(current);
}

function rejected(text: string, code: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Rejected, text.slice(0, 120));
    assert.equal(result.diagnostics().count(), 1, text.slice(0, 120));
    assert.equal(result.diagnostics().at(0).code(), code, text.slice(0, 120));
    assert.throws(() => result.program());
}

test("each signed and unsigned integer width accepts its real endpoints, not the adjacent outside values", () => {
    for (const width of [8, 16, 32, 64]) {
        for (const signed of [true, false]) {
            const type = (signed ? "int" : "uint") + width;
            const bound = 1n << BigInt(signed ? width - 1 : width);
            const low = signed ? -bound : 0n;
            const high = bound - 1n;
            for (const value of [low, low + 1n, high - 1n, high]) {
                assert.equal(pattern(type, value.toString()), BigInt.asUintN(width, value));
            }
            for (const value of [low - 1n, high + 1n]) rejected(returned(type, value.toString()), "NUM01");
        }
    }
    assert.equal(pattern("int8", "(-((0b1000_0000)))"), 128n);
    assert.equal(pattern("int16", "-0o100_000"), 32768n);
    assert.equal(pattern("uint64", "0xFFFF_FFFF_FFFF_FFFF"), 0xffff_ffff_ffff_ffffn);
    assert.equal(pattern("uint64", "+9_007_199_254_740_993"), 9007199254740993n);
    assert.equal(pattern("uint8", "-0"), 0n);
    rejected(returned("int8", "127.0"), "NUM01");
    rejected(returned("int8", "int8((128))"), "NUM01");
    rejected(returned("uint32", "uint32((-1))"), "NUM01");
});

test("IEEE literal conversion rounds once, including halfway, carry, signed zero and the subnormal boundary", () => {
    const cases: [string, string, bigint][] = [
        ["float32", "9223372586610589697", 0x5f000001n],
        ["float32", "9223372586610589696", 0x5f000000n],
        ["float32", "16777217", 0x4b800000n],
        ["float32", "16777219", 0x4b800002n],
        ["float32", "1.9999999999999999", 0x40000000n],
        ["float32", "-0.0", 0x80000000n],
        ["float32", "-1e-100", 0x80000000n],
        ["float32", "1.40129846e-45", 1n],
        ["float32", "1.17549435e-38", 0x00800000n],
        ["float32", "3.402823466e38", 0x7f7fffffn],
        ["float64", "9007199254740993", 0x4340000000000000n],
        ["float64", "9007199254740995", 0x4340000000000002n],
        ["float64", "0.1", 0x3fb999999999999an],
        ["float64", "1.7_976931348623157e+3_08", 0x7fefffffffffffffn],
        ["float64", "-0", 0x8000000000000000n],
        ["float64", "4.94e-324", 1n],
        ["float64", "2.2250738585072014e-308", 0x0010000000000000n],
    ];
    for (const [type, text, expected] of cases) assert.equal(pattern(type, text), expected, text);
    for (const [type, text] of [["float32", "3.4028236e38"], ["float64", "1.7976931348623159e308"],
        ["float64", "0x1" + "0".repeat(256)]]) {
        assert.ok(type && text);
        rejected(returned(type, text), "NUM01");
    }
});

test("late nonzero digits decide exact binary64 ties and enormous cancelling exponents stay bounded", () => {
    const halfway = "0." + (5n ** 1075n).toString().padStart(1075, "0");
    assert.equal(pattern("float64", halfway), 0n);
    assert.equal(pattern("float64", halfway + "0".repeat(4000) + "1"), 1n);
    const count = 30000;
    assert.equal(pattern("float64", "1" + "0".repeat(count) + "e-" + count), 0x3ff0000000000000n);
    assert.equal(pattern("float64", ".0" + "0".repeat(count) + "1e" + (count + 2)), 0x3ff0000000000000n);
    assert.equal(pattern("float64", "-1e-" + "9".repeat(count)), 1n << 63n);
    assert.equal(pattern("float64", "0e" + "9".repeat(count)), 0n);
    rejected(returned("float64", "1e" + "9".repeat(count)), "NUM01");
});

test("unconstrained defaults, explicit conversions and signs on established operands are separate decisions", () => {
    const context = inspect("function example(arg:int8):void{1; 2e0; -arg; +arg; int8(128.0); int8(int16(128)); float32(9223372586610589697);}");
    const { expression, use, domain } = context;
    assert.equal(domain(expression()), "Int32");
    assert.equal(domain(expression(1)), "Float64");
    assert.equal(expression(2).operator(), "Negate");
    assert.equal(domain(expression(2)), "Int8");
    assert.equal(expression(3).operator(), "Positive");
    assert.equal(expression(4).conversionRule(), "TruncateOrFault");
    assert.equal(domain(use(expression(4).argumentAt(0))), "Float64");
    assert.equal(expression(5).conversionRule(), "IntegerModulo");
    assert.equal(bits(use(expression(6).argumentAt(0))), 0x5f000001n);
    assert.equal(expression(6).conversionRule(), "Preserve");
    rejected("function example():void{2147483648;}", "NUM01");
    rejected("function example():void{-true;}", "BODY03");
    rejected(returned("int32", "int16(2)"), "BODY02");
});

test("a literal chooses its default or unique fitting overload, never by declaration order or expected output", () => {
    const overload = (type: string) => "function pick(input:" + type + "):" + type + "{return input;}";
    for (const [first, second] of [["int32", "int16"], ["int16", "int32"]]) {
        assert.ok(first && second);
        const pair = overload(first) + overload(second);
        const { expression, domain, use } = inspect(pair + returned("int32", "pick((10))"), 2);
        const selected = expression();
        assert.equal(domain(selected), "Int32");
        assert.equal(domain(use(selected.argumentAt(0))), "Int32");
        rejected(pair + returned("int16", "pick(10)"), "BODY02");
    }
    const pair = overload("uint16") + overload("int16");
    rejected(pair + returned("int16", "pick(10)"), "CALL04");
    rejected(pair + returned("int16", "pick(80000)"), "CALL03");
    const { expression, use, domain } = inspect(pair + returned("int16", "pick(-32768)"), 2);
    assert.equal(domain(use(expression().argumentAt(0))), "Int16");
    assert.equal(domain(expression()), "Int16");
    const mixed = "function tag(a:int32,b:int16):void{} function tag(a:int16,b:int32):void{}";
    rejected(mixed + "function test():void{tag(1,2);}", "CALL04");
});

test("literal injection, conditionals and equality respect the selected type rather than widening after selection", () => {
    const optional = inspect(returned("int32|uint16", "3"));
    assert.equal(optional.domain(optional.expression()), "Int32");
    rejected(returned("int16|uint16", "3"), "NUM02");
    const result = inspect("function caseOf(flag:boolean):int8{return flag ? -128 : (+127);}");
    for (const slot of [1, 2]) assert.equal(result.domain(result.use(result.child(result.expression().node(), slot))), "Int8");
    const compare = inspect("function isSame(input:uint64):boolean{return 9007199254740993 === input;}");
    assert.equal(compare.domain(compare.use(compare.child(compare.expression().node()))), "UInt64");
    const equal = inspect(returned("boolean", "2.0 === 2"));
    assert.equal(equal.domain(equal.use(equal.child(equal.expression().node(), 1))), "Float64");
    const callable = inspect("function test(apply:(arg:uint32)=>int32):int32{return apply(4294967295);}");
    assert.equal(callable.domain(callable.use(callable.expression().argumentAt(0))), "UInt32");
    rejected("function isSame(input:uint8):boolean{return input === 256;}", "NUM01");
});

test("the source width is charged at the literal once before overload trials, every earlier cut is terminal", () => {
    const spelling = "9_007_199_254_740_993";
    const text = "function use(input:uint64):void{} function use(input:int8):void{} export function main():void{use(" + spelling + ");}";
    const sites = new Set<string>();
    let complete = false;
    for (let cap = 0; cap < 500; cap += 1) {
        const result = check(text, new ProjectLimits(1, text.length, 100, 2, 10, cap, 0xffff_ffff, evaluation));
        if (result.kind() === Accepted) {
            complete = true;
            break;
        }
        assert.equal(result.kind(), Limited);
        assert.throws(() => result.program());
        const limit = result.limit();
        const site = limit.site();
        if (site.operation() === "literal") {
            assert.equal(limit.requested(), spelling.length);
            assert.equal(site.span()?.start(), text.indexOf(spelling));
            assert.equal(site.span()?.end(), text.indexOf(spelling) + spelling.length);
            sites.add(String(limit.used()));
        }
    }
    assert.ok(complete);
    assert.equal(sites.size, 1);
});
