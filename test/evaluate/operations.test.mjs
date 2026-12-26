import assert from "node:assert/strict";
import { before, test } from "node:test";
import { arm, element, field, fixed, load, Program, target } from "./build.mjs";

before(load);

// Evaluates a function whose result has the type. `write` gives the place or the slot with the result.
function result(program, type, write, limits) {
    const code = program.code(), out = code.output(type), from = write(code);
    code.leave(out, Array.isArray(from) ? code.copy(code.temporary(type), from) : from);
    return program.value(code.done("result", out), limits);
}
const constant = (program, type, value) => ({ constant: program.number(value, type) });

const widths = { int8: 8n, int16: 16n, int32: 32n, int64: 64n, uint8: 8n, uint16: 16n, uint32: 32n, uint64: 64n };
const wrap = (type, value) => type.startsWith("u") ? BigInt.asUintN(Number(widths[type]), value) : BigInt.asIntN(Number(widths[type]), value);
const samples = type => {
    const width = widths[type], least = type.startsWith("u") ? 0n : -(1n << width - 1n), most = wrap(type, -1n) === -1n ? (1n << width - 1n) - 1n : (1n << width) - 1n;
    return [least, least + 1n, most - 1n, most, 0n, 1n, 2n, 7n, wrap(type, -1n), wrap(type, -7n)];
};
const operators = {
    Add: (a, b) => a + b, Subtract: (a, b) => a - b, Multiply: (a, b) => a * b, Divide: (a, b) => b === 0n ? "ZeroDivisor" : a / b,
    Remainder: (a, b) => b === 0n ? "ZeroDivisor" : a % b, BitAnd: (a, b) => a & b, BitOr: (a, b) => a | b, BitXor: (a, b) => a ^ b,
};

test("integers of every width follow the policy and name the fault", () => {
    for (const type of Object.keys(widths)) {
        for (const [name, apply] of Object.entries(operators)) {
            for (const checked of [true, false]) {
                const values = samples(type), at = Object.keys(operators).indexOf(name);
                for (const [position, left] of values.entries()) {
                    const right = values[(position * 3 + at) % values.length], exact = apply(left, right);
                    const program = new Program();
                    const actual = result(program, program[type], code => code.compute(code.temporary(program[type]), name,
                        constant(program, type, left), constant(program, type, right), { type, checked }));
                    const bitwise = name.startsWith("Bit");
                    const expected = typeof exact === "string" ? "escaped: " + exact
                        : checked && !bitwise && wrap(type, exact) !== exact ? "escaped: Overflow" : wrap(type, exact);
                    assert.equal(typeof actual === "number" ? BigInt(actual) : actual, expected, [type, name, left, right, checked].join(" "));
                }
            }
        }
    }
});

test("a shift and a power have a uint32 on the right", () => {
    for (const [type, value, count, name, expected] of [["int8", -128, 7, "ShiftRight", -1], ["uint8", 128, 7, "ShiftRight", 1], ["uint8", 1, 8, "ShiftRight", "escaped: ShiftRange"],
        ["int32", 1, 31, "ShiftLeft", "escaped: Overflow"], ["uint32", 1, 31, "ShiftLeft", 2147483648], ["int64", 1, 62, "ShiftLeft", 1n << 62n], ["int64", 1, 64, "ShiftLeft", "escaped: ShiftRange"],
        ["int8", -128, 7, "ShiftRightUnsigned", 1], ["int32", -1, 32, "ShiftRightUnsigned", "escaped: ShiftRange"], ["int64", -1, 1, "ShiftRightUnsigned", (1n << 63n) - 1n],
        ["int64", -3, 39, "Power", -(3n ** 39n)], ["int64", 3, 40, "Power", "escaped: Overflow"], ["uint8", 0, 0, "Power", 1]]) {
        const program = new Program();
        assert.equal(result(program, program[type], code => code.compute(code.temporary(program[type]), name, constant(program, type, value), constant(program, "uint32", count), { type })), expected);
    }
});

test("one operand", () => {
    for (const [type, name, value, expected] of [["int32", "Negate", 5, -5], ["int32", "Negate", -2147483648, "escaped: Overflow"], ["uint8", "Complement", 1, 254],
        ["int8", "Complement", 1, -2], ["float64", "Negate", 0, -0], ["int16", "Positive", -3, -3], ["uint32", "Negate", 1, "escaped: Overflow"]]) {
        const program = new Program();
        assert.equal(result(program, program[type], code => code.computeOne(code.temporary(program[type]), name, constant(program, type, value), type)), expected);
    }
});

test("floating numbers never fail", () => {
    for (const [type, name, left, right, expected] of [["float64", "Divide", 1, 0, Infinity], ["float64", "Remainder", 5.5, 2, 1.5], ["float64", "Add", 0.1, 0.2, 0.1 + 0.2],
        ["float16", "Add", 1, 2 ** -11, 1], ["float16", "Multiply", 65504, 2, Infinity],
        ["bfloat16", "Divide", 2 ** -126, 128, 2 ** -133], ["bfloat16", "Add", 1, 2 ** -8, 1],
        ["float32", "Add", 0.1, 0.2, Math.fround(Math.fround(0.1) + Math.fround(0.2))], ["float32", "Multiply", 3e38, 10, Infinity], ["float64", "Subtract", Infinity, Infinity, NaN]]) {
        const program = new Program();
        assert.equal(result(program, program[type], code => code.compute(code.temporary(program[type]), name, constant(program, type, left), constant(program, type, right), { type })), expected);
    }
});

test("the compiler does not work out the power of a float", () => {
    const program = new Program();
    assert.match(String(result(program, program.float64, code => code.compute(code.temporary(program.float64), "Power", constant(program, "float64", 2), constant(program, "float64", 0.5), { type: "float64" }))), /rohibited/);
});

test("conversions", () => {
    for (const [from, to, value, checked, expected] of [["int32", "uint8", 300, false, 44], ["int32", "uint8", 300, true, "escaped: Overflow"], ["int32", "int64", -1, false, -1n],
        ["float64", "int32", -2.9, false, -2], ["float64", "int32", 1e10, false, "escaped: ConversionRange"], ["float64", "int32", NaN, false, "escaped: ConversionRange"],
        ["float64", "float16", 1.0004882812500002, false, 1.0009765625],
        ["float64", "bfloat16", 1.0039062500000002, false, 1.0078125],
        ["int32", "float16", -65520, false, -Infinity], ["float16", "bfloat16", -0, false, -0],
        ["bfloat16", "int32", -2.5, false, -2], ["bfloat16", "float16", 2 ** -25, false, 0],
        ["uint64", "float64", (1n << 64n) - 1n, false, 2 ** 64], ["int32", "float32", 16777217, false, 16777216], ["float64", "float32", 0.1, false, Math.fround(0.1)]]) {
        const program = new Program();
        assert.equal(result(program, program[to], code => code.convert(code.temporary(program[to]), from, to, constant(program, from, value), checked)), expected, [from, to, value].join(" "));
    }
});

test("comparisons of numbers", () => {
    const relations = { equal: (a, b) => a === b, "not equal": (a, b) => a !== b, less: (a, b) => a < b, "less or equal": (a, b) => a <= b, greater: (a, b) => a > b, "greater or equal": (a, b) => a >= b };
    for (const [type, values] of [["int32", [-2, 0, 3]], ["uint64", [0n, 1n, (1n << 64n) - 1n]], ["int64", [-1n, 0n, 1n << 40n]], ["float16", [NaN, -0, 0, 1.5, Infinity]], ["bfloat16", [NaN, -0, 0, 1.5, Infinity]], ["float64", [NaN, -0, 0, 1.5, Infinity]]]) {
        for (const [name, apply] of Object.entries(relations)) for (const left of values) for (const right of values) {
            const program = new Program();
            assert.equal(result(program, program.truth, code => code.compare(code.temporary(program.truth), name, constant(program, type, left), constant(program, type, right), type)),
                apply(left, right), [type, name, left, right].join(" "));
        }
    }
});

test("comparisons of texts and truth values, and not", () => {
    for (const [left, right] of [["a", "a"], ["a", "b"], ["", "\u{1f600}"]]) for (const name of ["equal", "not equal"]) {
        const program = new Program();
        assert.equal(result(program, program.truth, code => code.compare(code.temporary(program.truth), name, { constant: program.textValue(left) }, { constant: program.textValue(right) }, "text")),
            (left === right) === (name === "equal"));
    }
    for (const left of [true, false]) for (const right of [true, false]) {
        const program = new Program();
        assert.equal(result(program, program.truth, code => code.compare(code.temporary(program.truth), "equal", { constant: program.truthValue(left) }, { constant: program.truthValue(right) }, "truth")), left === right);
        const other = new Program();
        assert.equal(result(other, other.truth, code => code.negate(code.temporary(other.truth), { constant: other.truthValue(left) })), !left);
    }
});

test("a bound lets only an index below the length through", () => {
    for (const [index, expected] of [[0, 1], [2, 1], [3, "escaped: Bounds"], [4294967295, "escaped: Bounds"]]) {
        const program = new Program();
        assert.equal(result(program, program.int32, code => { code.bound(constant(program, "uint32", index), constant(program, "uint32", 3)); return [slot(code, program.int32, 1)]; }), expected);
    }
});

// A local variable with an int32.
function slot(code, type, value) {
    const it = code.local(type);
    code.writeConstant([it], typeof value === "number" ? code.program.number(value) : value.constant);
    return it;
}
// An object with these int32 fields in a temporary.
function record(code, type, ...values) {
    const it = code.begin(code.temporary(type));
    values.forEach((value, at) => code.writeConstant([it, field(at, code.program.int32)], code.program.number(value)));
    code.complete(it);
    return it;
}

test("an object is copied with everything inside, and a loan reaches the original", () => {
    const program = new Program(), { int32 } = program, point = program.record("Point", { x: int32, y: int32 }), line = program.record("Line", { from: point, to: point });
    assert.deepEqual(result(program, line, code => {
        const it = code.local(line), made = code.begin(code.temporary(line));
        code.write([made, field(0, point)], record(code, point, 1, 2));
        code.write([made, field(1, point)], record(code, point, 3, 4));
        code.complete(made);
        code.write([it], made);
        const other = code.local(line);
        code.write([other], code.copy(code.temporary(line), [it]));
        code.writeConstant([it, field(0, point), field(1, int32)], program.number(20));
        const loan = code.lend(code.temporary(point, "change"), [other, field(1, point)]);
        code.writeConstant([loan, target(point), field(0, int32)], program.number(30));
        code.write([it, field(1, point)], code.move(code.temporary(point), [other, field(1, point)]));
        code.write([other, field(1, point)], code.copy(code.temporary(point), [it, field(0, point)]));
        code.writeConstant([other, field(1, point), field(1, int32)], program.number(9));
        return [it];
    }), [[1, 20], [30, 4]]);
});

test("a pin changes nothing", () => {
    const program = new Program(), { int32 } = program, point = program.record("Point", { x: int32, y: int32 });
    assert.deepEqual(result(program, point, code => {
        const it = code.local(point);
        code.write([it], record(code, point, 1, 2));
        const pin = code.pin([it], point);
        code.writeConstant([it, field(1, int32)], program.number(7));
        code.unpin(pin);
        code.writeConstant([it, field(0, int32)], program.number(5));
        return [it];
    }), [5, 7]);
});

test("arrays: elements by slot and by constant, and filled ones", () => {
    const program = new Program(), { int32, uint32 } = program, five = program.array(int32, 5);
    assert.deepEqual(result(program, five, code => {
        const it = code.local(five), at = slot(code, uint32, constant(program, "uint32", 3));
        code.write([it], code.items(code.temporary(five), [1, 2, 3, 4, 5].map(value => ({ constant: program.number(value) }))));
        code.write([it, element(at, int32)], code.compute(code.temporary(int32), "Add", [it, element(at, int32)], [it, fixed(program.number(4, "uint32"), int32)]));
        return [it];
    }), [1, 2, 3, 9, 5]);
    const other = new Program(), many = other.array(other.int32, 1_000_000);
    assert.deepEqual(result(other, many, code => {
        const it = code.local(many), at = slot(code, other.uint32, constant(other, "uint32", 700_000)), copy = code.local(many);
        code.write([it], code.fill(code.temporary(many)));
        const loan = code.lend(code.temporary(other.int32, "change"), [it, element(at, other.int32)]);
        const read = code.compute(code.temporary(other.int32), "Add", [loan, target(other.int32)], 5);
        code.write([loan, target(other.int32)], read);
        code.writeConstant([it, fixed(other.number(3, "uint32"), other.int32)], other.number(8));
        code.write([copy], code.copy(code.temporary(many), [it]));
        code.writeConstant([it, fixed(other.number(4, "uint32"), other.int32)], other.number(1));
        code.writeConstant([copy, fixed(other.number(3, "uint32"), other.int32)], other.number(0));
        return [copy];
    }), { filled: { 700000: 5 } });
});

test("unions: widening, tests, payloads and narrower unions", () => {
    const make = () => {
        const program = new Program(), { int32, text, absence } = program;
        return { program, int32, text, absence, small: program.union(int32, absence), large: program.union(int32, text, absence) };
    };
    for (const [value, expected] of [["number", [true, false]], ["absence", [false, true]]]) {
        const { program, int32, text, absence, small, large } = make(), pair = program.array(program.truth, 2);
        assert.deepEqual(result(program, pair, code => {
            const it = code.local(small), wide = code.local(large);
            const from = value === "number" ? [int32, { constant: program.number(4) }] : [absence, { constant: program.absent() }];
            code.write([it], code.widen(code.temporary(small), ...from));
            code.write([wide], code.widen(code.temporary(large), small, code.copy(code.temporary(small), [it])));
            return code.items(code.temporary(pair), [int32, absence].map(type => code.testArm(code.temporary(program.truth), [wide], type)));
        }), expected);
    }
    const { program, int32, text, large } = make();
    assert.equal(result(program, large, code => {
        const it = code.local(large), loan = code.temporary(int32, "change");
        code.write([it], code.widen(code.temporary(large), int32, { constant: program.number(4) }));
        code.lend(loan, [it, arm(int32)]);
        code.write([loan, target(int32)], code.compute(code.temporary(int32), "Add", [loan, target(int32)], 6));
        return [it];
    })[0], 10);
    const last = make();
    assert.deepEqual(result(last.program, last.large, code => code.widen(code.temporary(last.large), last.text, { constant: last.program.textValue("x") })), ["x"]);
});

test("a union is converted to one that has the active arm", () => {
    for (const held of ["number", "text", "absence"]) for (const loan of [true, false]) {
        const program = new Program(), { int32, text, absence, truth } = program, to = program.union(int32, absence), other = program.union(int32, text, absence);
        const known = { number: [int32, program.number(4)], text: [text, program.textValue("x")], absence: [absence, program.absent()] }[held];
        const run = () => result(program, truth, code => {
            const own = code.local(other), content = loan ? "read" : "value";
            code.write([own], code.widen(code.temporary(other), known[0], { constant: known[1] }));
            const value = loan ? code.lend(code.temporary(other, "read"), [own], "read") : code.move(code.temporary(other), [own]);
            const made = code.widen(code.temporary(to, content), other, value);
            return code.testArm(code.temporary(truth), loan ? [made, target(to)] : [made], known[0]);
        });
        if (held === "text") assert.throws(run, /not in the new union/);
        else assert.equal(run(), true);
    }
});

test("a loan that is widened shows its referent as the arm", () => {
    const program = new Program(), { int32, absence, truth } = program, point = program.record("Point", { x: int32 }), maybe = program.union(point, absence);
    const callee = program.code(), it = callee.input(maybe, "read"), out = callee.output(int32);
    callee.choose([callee.testArm(callee.temporary(truth), [it, target(maybe)], point)],
        () => callee.leave(out, callee.copy(callee.temporary(int32), [it, target(maybe), arm(point), field(0, int32)])), () => { callee.writeConstant([out], program.number(-1)); callee.end(); });
    const read = callee.done("read", out);
    assert.equal(result(program, int32, code => {
        const own = code.local(point);
        code.write([own], record(code, point, 12));
        const loan = code.lend(code.temporary(point, "read"), [own], "read");
        return code.call(read, [code.widen(code.temporary(maybe, "read"), point, loan)], code.temporary(int32));
    }), 12);
});

test("module constants are read in place and copied when they are taken", () => {
    const program = new Program(), { int32, uint32, text, truth, absence } = program;
    const maybe = program.union(text, absence), row = program.array(int32, 6), entry = program.record("Entry", { name: maybe, row });
    const value = program.aggregate(entry, [program.aggregate(maybe, [program.textValue("n")]), program.filled(row, { 1: program.number(7), 4: program.number(9) })]);
    const it = program.constant("entry", entry, value);
    const all = program.record("All", { parts: program.array(int32, 4), named: truth, copy: entry });
    assert.deepEqual(result(program, all, code => {
        const from = (...steps) => code.constantPlace(it, entry, ...steps), at = slot(code, uint32, constant(program, "uint32", 4));
        const parts = [1, 2, 0].map(position => code.copy(code.temporary(int32), from(field(1, row), fixed(program.number(position, "uint32"), int32))));
        const loan = code.lend(code.temporary(int32, "read"), from(field(1, row), element(at, int32)), "read");
        parts.push(code.copy(code.temporary(int32), [loan, target(int32)]));
        const copy = code.local(entry);
        code.write([copy], code.copy(code.temporary(entry), from()));
        code.writeConstant([copy, field(1, row), fixed(program.number(1, "uint32"), int32)], program.number(0));
        const made = code.begin(code.temporary(all));
        code.write([made, field(0, program.array(int32, 4))], code.items(code.temporary(program.array(int32, 4)), parts));
        code.write([made, field(1, truth)], code.testArm(code.temporary(truth), from(field(0, maybe)), text));
        code.write([made, field(2, entry)], code.move(code.temporary(entry), [copy]));
        code.complete(made);
        return made;
    }), [[7, 0, 0, 9], true, [["n"], { filled: { 4: 9 } }]]);
});

test("a constant of a union has the arm of its payload", () => {
    for (const first of ["text", "number"]) {
        const program = new Program(), { int32, text, absence, truth } = program, none = first === "text" ? [text, int32] : [int32, text];
        const point = program.record("Point", { x: int32 }), row = program.array(int32, 9), call = program.callable([], int32);
        const callee = program.code(), out = callee.output(int32);
        callee.writeConstant([out], program.number(6));
        callee.end();
        const types = [...none, absence, point, row, call], union = program.union(...types), six = callee.done("six", out);
        const payloads = new Map([[int32, program.number(4)], [text, program.textValue("t")], [absence, program.absent()], [point, program.aggregate(point, [program.number(5)])],
            [row, program.filled(row, { 0: program.number(7), 8: program.number(9) })], [call, program.functionValue(call, six)]]);
        const answers = program.array(truth, types.length * 3), constants = types.map(type => program.constant("value" + type, union, program.aggregate(union, [payloads.get(type)])));
        const code = program.code(), all = program.array(answers, types.length), result = code.output(all);
        const rows = types.map((type, index) => {
            const known = code.constantPlace(constants[index], union), copy = code.local(union), taken = code.local(union);
            code.write([copy], code.copy(code.temporary(union), known));
            code.writeConstant([taken], program.aggregate(union, [payloads.get(type)]));
            return code.items(code.temporary(answers), [known, [copy], [taken]].flatMap(place => types.map(arm => code.testArm(code.temporary(truth), place, arm))));
        });
        code.leave(result, code.items(code.temporary(all), rows));
        // Most of the answers are false, so the constant lists those that are true.
        const found = program.value(code.done("start", result)).map(({ filled }) => Object.keys(filled).map(Number));
        assert.deepEqual(found, types.map((type, index) => [0, 1, 2].map(row => row * types.length + index)));
    }
});

test("the payload of a constant is read in place, copied and taken", () => {
    const program = new Program(), { int32, absence } = program, point = program.record("Point", { x: int32, y: int32 }), row = program.array(int32, 9);
    const union = program.union(absence, point, row), five = program.array(int32, 6);
    const known = program.constant("point", union, program.aggregate(union, [program.aggregate(point, [program.number(5), program.number(6)])]));
    const filled = program.aggregate(union, [program.filled(row, { 0: program.number(7), 8: program.number(9) })]), many = program.constant("row", union, filled);
    const at = (...steps) => steps, last = fixed(program.number(8, "uint32"), int32), zero = fixed(program.number(0, "uint32"), int32), one = fixed(program.number(1, "uint32"), int32);
    assert.deepEqual(result(program, five, code => {
        const copy = code.local(union), taken = code.local(union), read = place => code.copy(code.temporary(int32), place);
        code.write([copy], code.copy(code.temporary(union), code.constantPlace(known, union)));
        code.writeConstant([taken], filled);
        return code.items(code.temporary(five), [code.constantPlace(known, union, arm(point), field(1, int32)), code.constantPlace(many, union, arm(row), last),
            [copy, ...at(arm(point), field(0, int32))], [taken, ...at(arm(row), zero)], [taken, ...at(arm(row), last)], [taken, ...at(arm(row), one)]].map(read));
    }), [6, 9, 5, 7, 9, 0]);
});

test("a test can name several arms, or the only type of a place", () => {
    const program = new Program(), { int32, text, absence, truth } = program, union = program.union(int32, text, absence), row = program.array(truth, 6);
    assert.deepEqual(result(program, row, code => {
        const it = code.local(union);
        code.write([it], code.widen(code.temporary(union), text, { constant: program.textValue("") }));
        const numbers = code.items(code.temporary(program.array(int32, 1)), [{ constant: program.number(1) }]);
        const only = [numbers, fixed(program.number(0, "uint32"), int32)]; // A place without arms.
        return code.items(code.temporary(row), [...[[int32, text], [text, absence], [int32, absence], [int32, absence, text]].map(types => code.testArm(code.temporary(truth), [it], ...types)),
            code.testArm(code.temporary(truth), only, int32), code.testArm(code.temporary(truth), only, text)]);
    }), [true, true, false, true, true, false]);
});

test("the zero of each type, and an array without one", () => {
    const program = new Program(), { int32, text, absence, truth, float64, int64 } = program, maybe = program.union(int32, absence), other = program.union(int32, text);
    const types = [int64, float64, truth, absence, maybe], five = program.array(truth, 7), at = program.number(1, "uint32");
    assert.deepEqual(result(program, five, code => {
        const [whole, real, truths, nothing, maybes] = types.map(type => { const it = code.local(program.array(type, 9)); code.write([it], code.fill(code.temporary(program.array(type, 9)))); return it; });
        const pick = type => fixed(at, type), test = (...input) => code.compare(code.temporary(truth), ...input);
        const kept = code.local(absence), pair = code.local(maybe);
        code.write([kept], code.copy(code.temporary(absence), [nothing, pick(absence)]));
        code.write([pair], code.copy(code.temporary(maybe), [maybes, pick(maybe)]));
        return code.items(code.temporary(five), [test("equal", [whole, pick(int64)], { constant: program.number(0n, "int64") }, "int64"),
            test("equal", [real, pick(float64)], { constant: program.number(0, "float64") }, "float64"), code.copy(code.temporary(truth), [truths, pick(truth)]),
            code.testArm(code.temporary(truth), [maybes, pick(maybe)], absence), code.testArm(code.temporary(truth), [maybes, pick(maybe)], int32),
            code.testArm(code.temporary(truth), [pair], absence), code.testArm(code.temporary(truth), [pair], int32)]);
    }), [true, true, false, true, false, true, false]);
    for (const [text, first] of [[true, "absence"], [false, "text"]]) {
        const program = new Program(), union = text ? program.union(program.text, program.absence) : program.union(program.truth, program.text), two = program.array(union, 2), name = program[first];
        assert.equal(result(program, program.truth, code => {
            const it = text ? code.fill(code.temporary(two)) : code.local(union);
            if (!text) code.writeConstant([it], program.aggregate(union, [program.textValue("x")]));
            return code.testArm(code.temporary(program.truth), text ? [it, fixed(program.number(1, "uint32"), union)] : [it], name);
        }), true);
    }
    const list = new Program(), either = list.union(list.int32, list.text), pair = list.array(either, 2);
    assert.deepEqual(result(list, pair, code => code.items(code.temporary(pair), [[list.int32, list.number(0)], [list.text, list.textValue("")]].map(([type, value]) =>
        code.widen(code.temporary(either), type, { constant: value })))), [[0], [""]]);
});

test("every element of a filled constant is found", () => {
    const program = new Program(), { int32, uint32 } = program, row = program.array(int32, 10), changes = { 1: 11, 4: 14, 5: 15, 8: 18 };
    const it = program.constant("row", row, program.filled(row, Object.fromEntries(Object.entries(changes).map(([at, value]) => [at, program.number(value)]))));
    assert.deepEqual(result(program, row, code => {
        const at = slot(code, uint32, constant(program, "uint32", 0)), out = code.items(code.temporary(row), Array.from({ length: 10 }, () => ({ constant: program.number(-1) })));
        for (let position = 0; position < 10; position += 1) {
            code.write([out, element(at, int32)], code.copy(code.temporary(int32), code.constantPlace(it, row, element(at, int32))));
            code.write([at], code.compute(code.temporary(uint32), "Add", [at], constant(program, "uint32", 1), { type: "uint32" }));
        }
        return out;
    }), { filled: changes });
});

test("a constant has the lists of its inner arrays, dense or filled", () => {
    const program = new Program(), { int32, absence } = program, inner = program.array(int32, 9), maybe = program.union(inner, absence), outer = program.array(maybe, 19), at = position => fixed(program.number(position, "uint32"), maybe);
    const list = values => program.filled(inner, Object.fromEntries(Object.entries(values).map(([position, value]) => [position, program.number(value)])));
    // The positions are written in another order than the one of the constant.
    const values = { 7: { filled: { 1: 7, 6: 67 } }, 2: [1, 2, 3, 4, 5, 6, 7, 8, 9], 13: { filled: {} }, 4: { filled: { 0: 4, 3: 34, 6: 64 } }, 11: [9, 8, 7, 6, 5, 4, 3, 2, 1] };
    assert.deepEqual(result(program, outer, code => {
        const it = code.local(outer);
        code.write([it], code.fill(code.temporary(outer)));
        for (const position of [7, 2, 13, 4, 11]) {
            const value = values[position], made = code.temporary(inner);
            if (Array.isArray(value)) code.items(made, value.map(number => ({ constant: program.number(number) })));
            else code.copy(made, code.constantPlace(program.constant("list" + position, inner, list(value.filled)), inner));
            code.write([it, at(position)], code.widen(code.temporary(maybe), inner, made));
        }
        return [it];
    }), { filled: Object.fromEntries(Object.entries(values).map(([position, value]) => [position, [value]])) });
});

test("a zero, a constant and an object are lent as the arm of a union, and copied from there", () => {
    for (const kind of ["zero", "constant", "object"]) {
        const program = new Program(), { int32, absence, truth } = program, point = program.record("Point", { x: int32 }), row = program.array(int32, 9);
        const type = kind === "zero" ? int32 : point, maybe = program.union(type, absence), all = program.record("All", { value: maybe, arm: truth });
        const list = program.constant("row", row, program.filled(row, { 1: program.number(5) })), known = program.constant("point", point, program.aggregate(point, [program.number(6)]));
        const callee = program.code(), it = callee.input(maybe, "read"), out = callee.output(all), made = callee.begin(callee.temporary(all));
        const again = callee.copy(callee.temporary(maybe, "read"), [it]);
        callee.write([made, field(0, maybe)], callee.copy(callee.temporary(maybe), [again, target(maybe)]));
        callee.write([made, field(1, truth)], callee.testArm(callee.temporary(truth), [made, field(0, maybe)], type));
        callee.complete(made);
        callee.leave(out, made);
        const read = callee.done("read", out);
        assert.deepEqual(result(program, all, code => {
            const place = { zero: () => code.constantPlace(list, row, fixed(program.number(3, "uint32"), int32)), constant: () => code.constantPlace(known, point), object: () => [record(code, point, 7)] }[kind]();
            const loan = code.lend(code.temporary(type, "read"), place, "read");
            return code.call(read, [code.widen(code.temporary(maybe, "read"), type, loan)], code.temporary(all));
        }), [[{ zero: 0, constant: [6], object: [7] }[kind]], true], kind);
    }
});

test("a loan of a union can be copied, and the zero of a constant has an arm and a payload", () => {
    const program = new Program(), { int32, absence, truth } = program, maybe = program.union(int32, absence), row = program.array(maybe, 9), numbers = program.array(int32, 9);
    const list = program.constant("list", row, program.filled(row, { 1: program.aggregate(maybe, [program.number(5)]) })), known = program.constant("numbers", numbers, program.filled(numbers, { 1: program.number(6) }));
    const all = program.record("All", { number: int32, absence: truth, value: truth, zero: int32, arm: truth });
    assert.deepEqual(result(program, all, code => {
        const own = code.local(maybe), other = code.local(maybe), at = position => fixed(program.number(position, "uint32"), maybe);
        code.write([own], code.copy(code.temporary(maybe), code.constantPlace(list, row, at(1))));
        const loan = code.lend(code.temporary(maybe, "read"), [own], "read"), again = code.copy(code.temporary(maybe, "read"), [loan]);
        const zero = code.lend(code.temporary(int32, "read"), code.constantPlace(known, numbers, fixed(program.number(3, "uint32"), int32)), "read"), wide = code.widen(code.temporary(maybe, "read"), int32, zero);
        const fields = [code.copy(code.temporary(int32), [again, target(maybe), arm(int32)]), code.testArm(code.temporary(truth), code.constantPlace(list, row, at(3)), absence),
            code.testArm(code.temporary(truth), code.constantPlace(list, row, at(3)), int32), code.copy(code.temporary(int32), [wide, target(maybe), arm(int32)]), code.testArm(code.temporary(truth), [wide, target(maybe)], int32)];
        const constantLoan = code.copy(code.temporary(maybe, "read"), [code.lend(code.temporary(maybe, "read"), code.constantPlace(list, row, at(1)), "read")]);
        const zeroLoan = code.copy(code.temporary(maybe, "read"), [code.lend(code.temporary(maybe, "read"), code.constantPlace(list, row, at(3)), "read")]);
        code.write([other], code.copy(code.temporary(maybe), [constantLoan, target(maybe)]));
        code.write([other], code.copy(code.temporary(maybe), [zeroLoan, target(maybe)]));
        const made = code.begin(code.temporary(all));
        fields.forEach((from, index) => code.write([made, field(index, [int32, truth, truth, int32, truth][index])], from));
        code.complete(made);
        return made;
    }), [5, true, false, 0, true]);
});

test("only the arm that is active can be used, also as a smaller union", () => {
    for (const used of ["number", "text", "absence", "small", "other", "none"]) for (const held of ["memory", "constant"]) {
        const program = new Program(), { int32, text, absence } = program, small = program.union(int32, absence), other = program.union(text, absence), large = program.union(int32, text, absence);
        const type = { number: int32, text, absence, small, other, none: small }[used], it = program.constant("known", large, program.aggregate(large, [used === "none" ? program.absent() : program.number(4)]));
        // `none` is an absence that is reached through the smaller union.
        const last = used === "none" ? absence : int32;
        const run = () => result(program, int32, code => {
            const own = code.local(large);
            code.write([own], code.copy(code.temporary(large), code.constantPlace(it, large)));
            const root = held === "memory" ? [own] : code.constantPlace(it, large), steps = type === small ? [arm(small), arm(last)] : [arm(type)];
            code.copy(code.temporary(type === small ? last : type), [...root, ...steps]);
            return slot(code, int32, 1);
        });
        if (["number", "small", "none"].includes(used)) assert.equal(run(), 1);
        else assert.throws(run, /arm is not active/, used);
    }
});

test("an index outside of an object is an error of the compiler", () => {
    for (const filled of [true, false]) for (const [index, fits] of [[2, true], [3, false], [4, false]]) {
        const program = new Program(), { int32 } = program, three = program.array(int32, 3);
        const run = () => result(program, int32, code => {
            const it = filled ? code.fill(code.temporary(three)) : code.items(code.temporary(three), [0, 0, 0].map(value => ({ constant: program.number(value) })));
            // Something behind the object, so that a wrong index would find it.
            const behind = code.items(code.temporary(three), [1, 2, 3].map(value => ({ constant: program.number(value) })));
            return code.compute(code.temporary(int32), "Add", [it, fixed(program.number(index, "uint32"), int32)], [behind, fixed(program.number(0, "uint32"), int32)]);
        });
        if (fits) assert.equal(run(), 1);
        else assert.throws(run, /No such/, String(index));
    }
});

test("truth values have no order", () => {
    const program = new Program();
    assert.throws(() => result(program, program.truth, code => code.compare(code.temporary(program.truth), "less", { constant: program.truthValue(true) }, { constant: program.truthValue(false) }, "truth")), /no order/);
});

test("each operand can be a module constant that is needed first", () => {
    const place = (code, name) => { const { program } = code; return code.constantPlace(program.constant(name, ...{ number: [program.int32, program.number(6)], index: [program.uint32, program.number(1, "uint32")],
        truth: [program.truth, program.truthValue(true)], maybe: [code.maybe, program.aggregate(code.maybe, [program.absent()])] }[name]), { number: program.int32, index: program.uint32, truth: program.truth, maybe: code.maybe }[name]); };
    const cases = {
        copy: code => code.copy(code.temporary(code.program.int32), place(code, "number")), lend: code => code.lend(code.temporary(code.program.int32, "read"), place(code, "number"), "read"),
        test: code => code.testArm(code.temporary(code.program.truth), place(code, "maybe"), code.program.absence), choose: code => code.choose(place(code, "truth"), () => {}),
        unary: code => code.computeOne(code.temporary(code.program.int32), "Complement", place(code, "number")), not: code => code.negate(code.temporary(code.program.truth), place(code, "truth")),
        convert: code => code.convert(code.temporary(code.program.int64), "int32", "int64", place(code, "number")),
        index: code => code.bound(place(code, "index"), constant(code.program, "uint32", 3)), length: code => code.bound(constant(code.program, "uint32", 0), place(code, "index")),
        left: code => code.compute(code.temporary(code.program.int32), "Add", place(code, "number"), 1), right: code => code.compute(code.temporary(code.program.int32), "Add", 1, place(code, "number")),
        first: code => code.compare(code.temporary(code.program.truth), "equal", place(code, "number"), 1), second: code => code.compare(code.temporary(code.program.truth), "equal", 1, place(code, "number")),
    };
    for (const [name, write] of Object.entries(cases)) {
        const program = new Program(), code = program.code();
        code.maybe = program.union(program.int32, program.absence);
        write(code);
        const evaluation = program.evaluate(code.done("start"), { lazy: true });
        assert.equal(evaluation.run(), "produced", name);
        assert.deepEqual(evaluation.asked, ["constant 0"], name);
    }
});
