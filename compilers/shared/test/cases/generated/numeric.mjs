// All expected integer values are calculated in the unbounded integers before reduction.
// Passing the two operands to the exported functions keeps both operations live.
import { runSet } from "./run.mjs";

const zero = "Division by zero",
    shift = "The shift count is out of range";
const bitsOf = width => value => (width === 64 ? { integer: String(value) } : Number(value));
const spelling = (width, signed) => (signed ? "int" : "uint") + width;

export function bytePairs(signed) {
    const type = spelling(8, signed),
        min = signed ? -128 : 0;
    const byte = n => Number(BigInt.asUintN(8, n - BigInt(min))) + min;
    const source = `
export function add(x: ${type}, y: ${type}): ${type} { return x + y; }
export function sub(x: ${type}, y: ${type}): ${type} { return x - y; }
export function mul(x: ${type}, y: ${type}): ${type} { return x * y; }
export function div(x: ${type}, y: ${type}): ${type} { return x / y; }
export function rem(x: ${type}, y: ${type}): ${type} { return x % y; }`;
    const calls = [];
    for (let a = min; a < min + 256; a++) {
        for (let b = min; b < min + 256; b++) {
            const x = BigInt(a),
                y = BigInt(b),
                given = [a, b];
            calls.push(
                { call: "add", with: given, gives: byte(x + y) },
                { call: "sub", with: given, gives: byte(x - y) },
                { call: "mul", with: given, gives: byte(x * y) },
            );
            if (b === 0) {
                calls.push({ call: "div", with: given, throws: zero }, { call: "rem", with: given, throws: zero });
            } else {
                calls.push(
                    { call: "div", with: given, gives: byte(x / y) },
                    { call: "rem", with: given, gives: Number(x % y) },
                );
            }
        }
    }
    return { name: type + " ordered pairs", source, calls };
}

function constants(source, type, vectors, calls) {
    for (const [index, [expression, gives]] of vectors.entries()) {
        const name = "constant" + index;
        source += `\nconst result${index}: ${type} = ${expression};\nexport function ${name}(): ${type} { return result${index}; }`;
        calls.push({ call: name, gives });
    }
    return source;
}

export function integer(width, signed) {
    const type = spelling(width, signed),
        value = bitsOf(width);
    const limit = 1n << BigInt(width - (signed ? 1 : 0)),
        low = signed ? -limit : 0n,
        high = limit - 1n;
    const edges = [low, low + 1n, high - 1n, high];
    if (width === 64) {
        edges.push(9007199254740993n);
    }
    const top = signed ? low : limit / 2n;
    const source = `import { wrappingAdd, wrappingMultiply } from "lang:arithmetic";
export function add(a: ${type}, b: ${type}): ${type} { return a + b; }
export function square(a: ${type}): ${type} { return a * a; }
export function divide(a: ${type}, b: ${type}): ${type} { return a / b; }
export function rem(a: ${type}, b: ${type}): ${type} { return a % b; }
export function left(a: ${type}, k: uint32): ${type} { return a << k; }
export function right(a: ${type}, k: uint32): ${type} { return a >> k; }
${edges.map((n, i) => `export function edge${i}(): ${type} { return ${n}; }`).join("\n")}`;
    const vectors = [
        ...edges.map((n, i) => [`edge${i}()`, value(n)]),
        [`wrappingAdd(${high}, 1)`, value(low)],
        [`wrappingMultiply(${high}, ${high})`, value(1n)],
        [`left(1, ${width - 1})`, value(top)],
    ];
    const calls = edges.map((n, i) => ({ call: "edge" + i, gives: value(n) }));
    const expect = (call, a, b, answer) =>
        calls.push({
            call,
            with: b === undefined ? [value(a)] : [value(a), typeof b === "number" ? b : value(b)],
            ...(typeof answer === "string" ? { throws: answer } : { gives: value(answer) }),
        });
    expect("add", high, 1n, low);
    expect("square", high, undefined, 1n);
    expect("left", 1n, width - 1, top);
    expect("right", high, 1, high / 2n);
    expect("divide", 1n, 0n, zero);
    expect("rem", 1n, 0n, zero);
    expect("left", 1n, width, shift);
    if (signed) {
        vectors.push([`divide(${low}, -1)`, value(low)], [`rem(${low}, -1)`, value(0n)], ["rem(-7, 3)", value(-1n)]);
        expect("divide", low, -1n, low);
        expect("rem", low, -1n, 0n);
        expect("rem", -7n, 3n, -1n);
        expect("right", -1n, 1, -1n);
    }
    return { name: type + " limits", source: constants(source, type, vectors, calls), calls };
}

export function powers(width, signed) {
    const type = spelling(width, signed),
        value = bitsOf(width);
    const source = `
export function power(a: ${type}, e: uint32): ${type} { return a ** e; }
export function fill(a: ${type}, k: uint32): ${type} { return a >>> k; }
export function assign(a: ${type}, e: uint32): ${type} { let b = a; b **= e; b >>>= 1; return b; }`;
    const wrap = n => (signed ? BigInt.asIntN(width, n) : BigInt.asUintN(width, n));
    const low = signed ? -(1n << BigInt(width - 1)) : 0n,
        high = signed ? -low - 1n : (1n << BigInt(width)) - 1n;
    const bases = [
        low,
        low + 1n,
        wrap(-3n),
        wrap(-2n),
        wrap(-1n),
        0n,
        1n,
        2n,
        3n,
        5n,
        7n,
        10n,
        15n,
        high / 2n,
        high - 1n,
        high,
    ];
    const calls = [];
    function expect(call, a, n, answer) {
        calls.push({
            call,
            with: [value(a), n],
            ...(typeof answer === "string" ? { throws: answer } : { gives: value(answer) }),
        });
    }
    for (const a of bases) {
        for (const e of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 15, 16, 21, 31, 32, 33, 62, 63, 64, 65, 66, 127]) {
            const exact = a ** BigInt(e),
                wrapped = wrap(exact);
            expect("power", a, e, wrapped);
            expect("assign", a, e, wrap(BigInt.asUintN(width, wrapped) >> 1n));
        }
        for (let k = 0; k < width; k++) {
            expect("fill", a, k, wrap(BigInt.asUintN(width, a) >> BigInt(k)));
        }
        expect("fill", a, width, shift);
    }
    const last = 4294967295;
    const large = [
        [0n, last, 0n],
        [1n, last, 1n],
    ];
    if (signed) {
        large.push([-1n, last, -1n], [-1n, last - 1, 1n]);
    }
    for (const [a, e, answer] of large) {
        expect("power", a, e, answer);
    }
    expect("power", 2n, last, 0n);
    return { name: type + " powers", source, calls };
}

export async function compareNumbers(compiler, example, options) {
    const { counts } = await runSet(compiler, [example], options);
    return counts;
}

// Expectations are the specified binary32 values, including a uint64 just above a tie.
export function rounding() {
    const source = `
        export function exact(n: uint64): float32 { return float32(n); }
        export function via(n: uint64): float32 { return float32(float64(n)); }
        export function sum(n: float32): float32 { return n + 1; }
        export function cancel(n: float32): float32 { return (n + 1) - n; }
        export function halve(n: float32): float32 { return n / 2; }
        export function negate(n: float32): float32 { return -n; }
        export function div(n: float32, d: float32): float32 { return n / d; }
        export function same(n: float32): boolean { return n === n; }
        export function lower(n: float32): boolean { return n < 1; }
    `;
    const n = { integer: "9223372586610589697" },
        tiny = 2 ** -126;
    const negative = { float: "-0" },
        nan = { float: "NaN" };
    const vectors = [
        ["exact(9_223_372_586_610_589_697)", "exact", [n], 2 ** 63 + 2 ** 40],
        ["via(9_223_372_586_610_589_697)", "via", [n], 2 ** 63],
        ["sum(16777216)", "sum", [16777216], 16777216],
        ["sum(16777218)", "sum", [16777218], 16777220],
        ["cancel(16777216)", "cancel", [16777216], 0],
        ["halve(1.1754943508222875e-38)", "halve", [tiny], tiny / 2],
        ["negate(0.0)", "negate", [0], negative],
        ["div(1.0, 0.0)", "div", [1, 0], { float: "Infinity" }],
    ];
    const calls = vectors.map(([, call, inputs, gives]) => ({ call, with: inputs, gives }));
    calls.push(
        { call: "div", with: [1, negative], gives: { float: "-Infinity" } },
        { call: "div", with: [0, 0], gives: nan },
        { call: "same", with: [nan], gives: false },
        { call: "lower", with: [nan], gives: false },
    );
    return {
        name: "binary32",
        source: constants(
            source,
            "float32",
            vectors.map(([text, , , answer]) => [text, answer]),
            calls,
        ),
        calls,
    };
}
