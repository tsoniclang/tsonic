import assert from "node:assert/strict";
import { cp, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { before, test } from "node:test";
import { compileClient } from "@tsonic/host/build";
import { accepted, collect, prepared } from "../../../build/project.mjs";
import { target } from "../../../build/target.mjs";

const integers = ["int8", "int16", "int32", "int64", "uint8", "uint16", "uint32", "uint64"],
    floats = ["float32", "float64"];
const both = [
    "Add",
    "Subtract",
    "Multiply",
    "Divide",
    "Remainder",
    "BitAnd",
    "BitOr",
    "BitXor",
    "ShiftLeft",
    "ShiftRight",
];
const bits = type => Number(type.match(/\d+/)[0]),
    signed = type => type[0] === "i",
    wide = type => /int64/.test(type);
const lowest = type => (signed(type) ? -(1n << BigInt(bits(type) - 1)) : 0n);
const highest = type => (1n << BigInt(bits(type) - (signed(type) ? 1 : 0))) - 1n;
const fits = (type, value) => value >= lowest(type) && value <= highest(type);
const wrapped = (type, value) => (signed(type) ? BigInt.asIntN : BigInt.asUintN)(bits(type), value);
const native = (type, value) => (wide(type) ? value : Number(value));
let functions, text;

before(async () => {
    const client = await compileClient("test/support/numbers.ts", {
        contracts: target.contracts,
        roots: ["src/index.ts"],
        hostRoots: ["src/index.ts"],
    });
    const root = {
        instance: "app",
        module: "src/main.ts",
        bytes: Buffer.from("export function sample(): void {}"),
        named: null,
    };
    const program = accepted(client, await collect(client, false, [root], {}));
    const choices = client.createChoices();
    client.selectName(choices, 0, "sample");
    const request = prepared(client, program, choices);
    const link = client.createModule(request, client.links(request));
    for (const suffix of ["wrapping", "checked", "sure"]) {
        for (const type of integers) {
            for (const operation of [...both, "Negate", "Complement"]) {
                client.add(link, [operation, type, suffix].join("_"), operation, type, suffix);
            }
        }
        for (const from of [...integers, ...floats]) {
            for (const to of [...integers, ...floats]) {
                client.addConversion(link, [from, to, suffix].join("_"), from, to, suffix);
            }
        }
    }
    for (const type of floats) {
        for (const operation of ["Add", "Subtract", "Multiply", "Divide", "Remainder", "Negate"]) {
            client.add(link, [operation, type].join("_"), operation, type, "wrapping");
        }
    }
    text = client.print(link);
    const folder = resolve(".temp/numbers");
    await mkdir(folder + "/runtime", { recursive: true });
    await cp("dist/runtime", folder + "/runtime", { recursive: true, filter: path => !path.endsWith(".ts") });
    await writeFile(folder + "/package.json", '{ "type": "module" }');
    await writeFile(folder + "/main.js", text);
    functions = await import(folder + "/main.js");
});

// The same numbers in every run.
function* random(seed) {
    for (let state = seed >>> 0; ;) {
        state = (Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0;
        yield state ^ (state >>> 13);
    }
}
const source = random(7),
    word = () => source.next().value >>> 0;

function samples(type) {
    const values = [
        0n,
        1n,
        2n,
        3n,
        7n,
        -1n,
        -2n,
        -3n,
        lowest(type),
        lowest(type) + 1n,
        highest(type),
        highest(type) - 1n,
        highest(type) >> 1n,
    ];
    for (let count = 0; count < 40; count += 1) {
        const value = (BigInt(word()) << 32n) | BigInt(word());
        values.push(wrapped(type, value), wrapped(type, value) >> BigInt(word() % bits(type)));
    }
    return [...new Set(values.filter(value => fits(type, value)))];
}

// The exact result, or the failure of the language.
function exact(operation, type, a, b) {
    switch (operation) {
        case "Add":
            return a + b;
        case "Subtract":
            return a - b;
        case "Multiply":
            return a * b;
        case "Divide":
            return b === 0n ? "ZeroDivisor" : a / b;
        case "Remainder":
            return b === 0n ? "ZeroDivisor" : a % b;
        case "BitAnd":
            return a & b;
        case "BitOr":
            return a | b;
        case "BitXor":
            return a ^ b;
        case "ShiftLeft":
            return b >= bits(type) ? "ShiftRange" : a << b;
        case "ShiftRight":
            return b >= bits(type) ? "ShiftRange" : a >> b;
        case "Negate":
            return -a;
        case "Complement":
            return wrapped(type, ~a);
    }
}

function run(name, ...inputs) {
    try {
        return functions[name](...inputs);
    } catch (error) {
        assert.deepEqual(
            [error.start, error.end, error.source, error.packageInstance],
            [3, 7, "src/main.ts", "app"],
            name + ": " + error.stack,
        );
        return error.category;
    }
}

function compare(name, expected, ...inputs) {
    const actual = run(name, ...inputs);
    assert.ok(
        Object.is(actual, expected),
        `${name}(${inputs.join(", ")}) is ${Object.is(actual, -0) ? "-0" : actual}, not ${expected}`,
    );
}

function outcome(type, value, checked) {
    if (typeof value === "string") {
        return value;
    }
    if (checked && !fits(type, value)) {
        return "Overflow";
    }
    return native(type, wrapped(type, value));
}

for (const type of integers) {
    test(`every operation of ${type}`, () => {
        const values = samples(type),
            counts = [0n, 1n, BigInt(bits(type) - 1), BigInt(bits(type)), 200n];
        for (const checked of [false, true]) {
            for (const operation of [...both, "Negate", "Complement"]) {
                const name = [operation, type, checked ? "checked" : "wrapping"].join("_"),
                    shifts = operation.startsWith("Shift");
                for (const a of values) {
                    for (const b of shifts ? [...counts, BigInt(word() % bits(type))] : values) {
                        const expected = outcome(type, exact(operation, type, a, b), checked);
                        compare(name, expected, native(type, a), shifts ? Number(b) : native(type, b));
                        if (checked && typeof expected !== "string") {
                            compare(
                                [operation, type, "sure"].join("_"),
                                expected,
                                native(type, a),
                                shifts ? Number(b) : native(type, b),
                            );
                        }
                    }
                }
            }
        }
    });
}

test("every conversion between integers", () => {
    for (const from of integers) {
        for (const to of integers) {
            for (const checked of [false, true]) {
                const name = [from, to, checked ? "checked" : "wrapping"].join("_");
                for (const value of samples(from)) {
                    const expected = outcome(to, value, checked);
                    compare(name, expected, native(from, value));
                    if (checked && typeof expected !== "string") {
                        compare([from, to, "sure"].join("_"), expected, native(from, value));
                    }
                }
            }
        }
    }
});

// Rounds an exact integer to a float with this many bits, ties to even.
function rounded(value, precision) {
    const size = value < 0n ? -value : value,
        length = size === 0n ? 0 : size.toString(2).length;
    if (length <= precision) {
        return Number(value);
    }
    const unit = 1n << BigInt(length - precision),
        half = unit / 2n,
        low = size % unit;
    const up = low > half || (low === half && (size / unit) % 2n === 1n),
        result = Number((size / unit + (up ? 1n : 0n)) * unit);
    return value < 0n ? -result : result;
}

test("every conversion from an integer to a float", () => {
    for (const from of integers) {
        for (const value of samples(from)) {
            compare(from + "_float64_wrapping", rounded(value, 53), native(from, value));
            compare(from + "_float32_wrapping", rounded(value, 24), native(from, value));
        }
    }
});

test("every conversion from a float to an integer", () => {
    const view = new DataView(new ArrayBuffer(8)),
        values = [0, -0, 0.5, -0.5, -0.99, 1.5, -1.5, NaN, Infinity, -Infinity, 5e-324, 1e300, -1e300];
    for (const to of integers) {
        for (const limit of [lowest(to), highest(to), highest(to) + 1n]) {
            const near = Number(limit);
            values.push(near, near + 0.5, near - 0.5, near + 1, near - 1, near * (1 + 2 ** -52), near * (1 - 2 ** -53));
        }
    }
    for (let count = 0; count < 2000; count += 1) {
        view.setUint32(0, word());
        view.setUint32(4, word());
        values.push(view.getFloat64(0), word() / 1024 - 2 ** 21);
    }
    for (const to of integers) {
        for (const checked of ["checked", "wrapping"]) {
            for (const from of floats) {
                for (const value of values) {
                    const input = from === "float32" ? Math.fround(value) : value;
                    const whole = Number.isFinite(input) ? BigInt(Math.trunc(input)) : null;
                    const expected = whole !== null && fits(to, whole) ? native(to, whole) : "ConversionRange";
                    compare([from, to, checked].join("_"), expected, input);
                    if (typeof expected !== "string") {
                        compare([from, to, "sure"].join("_"), expected, input);
                    }
                }
            }
        }
    }
});

test("operations of floats", () => {
    const view = new DataView(new ArrayBuffer(8)),
        values = [0, -0, 1, -1.5, NaN, Infinity, -Infinity, 1e-45, 3.4e38];
    for (let count = 0; count < 60; count += 1) {
        view.setUint32(0, word());
        view.setUint32(4, word());
        values.push(view.getFloat64(0), view.getFloat32(0));
    }
    const operations = {
        Add: (a, b) => a + b,
        Subtract: (a, b) => a - b,
        Multiply: (a, b) => a * b,
        Divide: (a, b) => a / b,
        Remainder: (a, b) => a % b,
        Negate: a => -a,
    };
    for (const [operation, compute] of Object.entries(operations)) {
        for (const x of values) {
            for (const y of values) {
                compare(operation + "_float64", compute(x, y), x, y);
                const a = Math.fround(x),
                    b = Math.fround(y);
                compare(operation + "_float32", Math.fround(compute(a, b)), a, b);
            }
        }
    }
    assert.ok(Object.is(run("float64_float32_wrapping", 0.1), Math.fround(0.1)));
    assert.ok(Object.is(run("float32_float64_wrapping", Math.fround(0.1)), Math.fround(0.1)));
});

test("a check is one comparison in place", () => {
    const body = name => text.slice(text.indexOf(`function ${name}(`)).split("\n}")[0];
    assert.match(body("Add_int32_checked"), /const (\S+) = a \+ b;\s+if \(\1 !== \(\1 \| 0\)\)/);
    assert.match(body("Add_int32_wrapping"), /return a \+ b \| 0;/);
    assert.match(body("Divide_uint32_checked"), /if \(b === 0\)/);
});

test("an operation that cannot fail has no check", () => {
    const parts = text.split(/^function /m).filter(part => /^\w+_sure\(/.test(part));
    assert.equal(parts.length, integers.length * (both.length + 2) + (integers.length + floats.length) ** 2);
    for (const part of parts) {
        assert.doesNotMatch(part, /\bif\b|site/, part);
    }
    assert.match(
        parts.find(part => part.startsWith("Add_int32_sure(")),
        /return a \+ b;/,
    );
});
