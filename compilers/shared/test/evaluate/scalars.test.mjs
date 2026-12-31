import assert from "node:assert/strict";
import { before, test } from "node:test";
import { constant, load, Program, result } from "./build.mjs";

before(load);

const widths = { int8: 8n, int16: 16n, int32: 32n, int64: 64n, uint8: 8n, uint16: 16n, uint32: 32n, uint64: 64n };
const wrap = (type, value) =>
    type.startsWith("u") ? BigInt.asUintN(Number(widths[type]), value) : BigInt.asIntN(Number(widths[type]), value);
const samples = type => {
    const width = widths[type],
        least = type.startsWith("u") ? 0n : -(1n << (width - 1n)),
        most = wrap(type, -1n) === -1n ? (1n << (width - 1n)) - 1n : (1n << width) - 1n;
    return [least, least + 1n, most - 1n, most, 0n, 1n, 2n, 7n, wrap(type, -1n), wrap(type, -7n)];
};
const operators = {
    Add: (a, b) => a + b,
    Subtract: (a, b) => a - b,
    Multiply: (a, b) => a * b,
    Divide: (a, b) => (b === 0n ? "ZeroDivisor" : a / b),
    Remainder: (a, b) => (b === 0n ? "ZeroDivisor" : a % b),
    BitAnd: (a, b) => a & b,
    BitOr: (a, b) => a | b,
    BitXor: (a, b) => a ^ b,
};

test("integers of every width follow the policy and name the fault", () => {
    for (const type of Object.keys(widths)) {
        for (const [name, apply] of Object.entries(operators)) {
            const values = samples(type),
                at = Object.keys(operators).indexOf(name);
            for (const [position, left] of values.entries()) {
                const right = values[(position * 3 + at) % values.length],
                    exact = apply(left, right);
                const checked = ["Add", "Subtract", "Multiply"].includes(name);
                for (const wrapping of checked ? [false, true] : [false]) {
                    const program = new Program();
                    const actual = result(program, program[type], code =>
                        code.compute(
                            code.temporary(program[type]),
                            name,
                            constant(program, type, left),
                            constant(program, type, right),
                            { type, wrapping },
                        ),
                    );
                    const expected =
                        typeof exact === "string"
                            ? "escaped: " + exact
                            : checked && !wrapping && wrap(type, exact) !== exact
                              ? "prohibited"
                              : wrap(type, exact);
                    assert.equal(
                        typeof actual === "number" ? BigInt(actual) : actual,
                        expected,
                        [type, name, left, right, wrapping].join(" "),
                    );
                }
            }
        }
    }
});

test("a shift and a power have a uint32 on the right", () => {
    for (const [type, value, count, name, expected, wrapping] of [
        ["int8", -128, 7, "ShiftRight", -1],
        ["uint8", 128, 7, "ShiftRight", 1],
        ["uint8", 1, 8, "ShiftRight", "escaped: ShiftRange"],
        ["int32", 1, 31, "ShiftLeft", -2147483648],
        ["uint32", 1, 31, "ShiftLeft", 2147483648],
        ["int64", 1, 62, "ShiftLeft", 1n << 62n],
        ["int64", 1, 64, "ShiftLeft", "escaped: ShiftRange"],
        ["int8", -128, 7, "ShiftRightUnsigned", 1],
        ["int32", -1, 32, "ShiftRightUnsigned", "escaped: ShiftRange"],
        ["int64", -1, 1, "ShiftRightUnsigned", (1n << 63n) - 1n],
        ["int64", -3, 39, "Power", -(3n ** 39n)],
        ["int64", 3, 40, "Power", "prohibited"],
        ["int64", 3, 40, "Power", BigInt.asIntN(64, 3n ** 40n), true],
        ["uint8", 0, 0, "Power", 1],
    ]) {
        const program = new Program();
        assert.equal(
            result(program, program[type], code =>
                code.compute(
                    code.temporary(program[type]),
                    name,
                    constant(program, type, value),
                    constant(program, "uint32", count),
                    { type, wrapping },
                ),
            ),
            expected,
        );
    }
});

test("one operand", () => {
    for (const [type, name, value, expected, wrapping] of [
        ["int32", "Negate", 5, -5],
        ["int32", "Negate", -2147483648, "prohibited"],
        ["int32", "Negate", -2147483648, -2147483648, true],
        ["uint8", "Complement", 1, 254],
        ["int8", "Complement", 1, -2],
        ["float64", "Negate", 0, -0],
        ["int16", "Positive", -3, -3],
        ["uint32", "Negate", 1, "prohibited"],
        ["uint32", "Negate", 1, 4294967295, true],
    ]) {
        const program = new Program();
        assert.equal(
            result(program, program[type], code =>
                code.computeOne(code.temporary(program[type]), name, constant(program, type, value), type, wrapping),
            ),
            expected,
        );
    }
});

test("floating numbers never fail", () => {
    for (const [type, name, left, right, expected] of [
        ["float64", "Divide", 1, 0, Infinity],
        ["float64", "Remainder", 5.5, 2, 1.5],
        ["float64", "Add", 0.1, 0.2, 0.1 + 0.2],
        ["float16", "Add", 1, 2 ** -11, 1],
        ["float16", "Multiply", 65504, 2, Infinity],
        ["bfloat16", "Divide", 2 ** -126, 128, 2 ** -133],
        ["bfloat16", "Add", 1, 2 ** -8, 1],
        ["float32", "Add", 0.1, 0.2, Math.fround(Math.fround(0.1) + Math.fround(0.2))],
        ["float32", "Multiply", 3e38, 10, Infinity],
        ["float64", "Subtract", Infinity, Infinity, NaN],
    ]) {
        const program = new Program();
        assert.equal(
            result(program, program[type], code =>
                code.compute(
                    code.temporary(program[type]),
                    name,
                    constant(program, type, left),
                    constant(program, type, right),
                    { type },
                ),
            ),
            expected,
        );
    }
});

test("the compiler does not work out the power of a float", () => {
    const program = new Program();
    assert.match(
        String(
            result(program, program.float64, code =>
                code.compute(
                    code.temporary(program.float64),
                    "Power",
                    constant(program, "float64", 2),
                    constant(program, "float64", 0.5),
                    { type: "float64" },
                ),
            ),
        ),
        /rohibited/,
    );
});

test("conversions", () => {
    for (const [from, to, value, expected] of [
        ["int32", "uint8", 300, 44],
        ["int32", "int64", -1, -1n],
        ["float64", "int32", -2.9, -2],
        ["float64", "int32", 1e10, "escaped: ConversionRange"],
        ["float64", "int32", NaN, "escaped: ConversionRange"],
        ["float64", "float16", 1.0004882812500002, 1.0009765625],
        ["float64", "bfloat16", 1.0039062500000002, 1.0078125],
        ["int32", "float16", -65520, -Infinity],
        ["float16", "bfloat16", -0, -0],
        ["bfloat16", "int32", -2.5, -2],
        ["bfloat16", "float16", 2 ** -25, 0],
        ["uint64", "float64", (1n << 64n) - 1n, 2 ** 64],
        ["int32", "float32", 16777217, 16777216],
        ["float64", "float32", 0.1, Math.fround(0.1)],
    ]) {
        const program = new Program();
        assert.equal(
            result(program, program[to], code =>
                code.convert(code.temporary(program[to]), from, to, constant(program, from, value)),
            ),
            expected,
            [from, to, value].join(" "),
        );
    }
});

test("comparisons of numbers", () => {
    const relations = {
        equal: (a, b) => a === b,
        "not equal": (a, b) => a !== b,
        less: (a, b) => a < b,
        "less or equal": (a, b) => a <= b,
        greater: (a, b) => a > b,
        "greater or equal": (a, b) => a >= b,
    };
    for (const [type, values] of [
        ["int32", [-2, 0, 3]],
        ["uint64", [0n, 1n, (1n << 64n) - 1n]],
        ["int64", [-1n, 0n, 1n << 40n]],
        ["float16", [NaN, -0, 0, 1.5, Infinity]],
        ["bfloat16", [NaN, -0, 0, 1.5, Infinity]],
        ["float64", [NaN, -0, 0, 1.5, Infinity]],
    ]) {
        for (const [name, apply] of Object.entries(relations)) {
            for (const left of values) {
                for (const right of values) {
                    const program = new Program();
                    assert.equal(
                        result(program, program.truth, code =>
                            code.compare(
                                code.temporary(program.truth),
                                name,
                                constant(program, type, left),
                                constant(program, type, right),
                                type,
                            ),
                        ),
                        apply(left, right),
                        [type, name, left, right].join(" "),
                    );
                }
            }
        }
    }
});

test("comparisons of texts and truth values, and not", () => {
    for (const [left, right] of [
        ["a", "a"],
        ["a", "b"],
        ["", "\u{1f600}"],
    ]) {
        for (const name of ["equal", "not equal"]) {
            const program = new Program();
            assert.equal(
                result(program, program.truth, code =>
                    code.compare(
                        code.temporary(program.truth),
                        name,
                        { constant: program.textValue(left) },
                        { constant: program.textValue(right) },
                        "text",
                    ),
                ),
                (left === right) === (name === "equal"),
            );
        }
    }
    for (const left of [true, false]) {
        for (const right of [true, false]) {
            const program = new Program();
            assert.equal(
                result(program, program.truth, code =>
                    code.compare(
                        code.temporary(program.truth),
                        "equal",
                        { constant: program.truthValue(left) },
                        { constant: program.truthValue(right) },
                        "truth",
                    ),
                ),
                left === right,
            );
            const other = new Program();
            assert.equal(
                result(other, other.truth, code =>
                    code.negate(code.temporary(other.truth), { constant: other.truthValue(left) }),
                ),
                !left,
            );
        }
    }
});

test("truth values have no order", () => {
    const program = new Program();
    assert.throws(
        () =>
            result(program, program.truth, code =>
                code.compare(
                    code.temporary(program.truth),
                    "less",
                    { constant: program.truthValue(true) },
                    { constant: program.truthValue(false) },
                    "truth",
                ),
            ),
        /no order/,
    );
});
