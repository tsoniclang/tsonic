import { examples } from "../../support/run-text.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { engine, generated } from "../../support/generated.mjs";
import { compile, exercise } from "../../support/project.mjs";

const { compareNumbers, bytePairs, integer, powers, rounding } = await generated("numeric");
const compare = async (context, sample) => context.diagnostic(JSON.stringify(await compareNumbers(engine, sample)));

for (const width of [8, 16, 32, 64]) {
    for (const signed of [true, false]) {
        const label = (signed ? "int" : "uint") + width;
        test(label + " limits and constants", context => compare(context, integer(width, signed)));
        test(label + " powers and shifts", context => compare(context, powers(width, signed)));
        if (width === 8) {
            test(label + " ordered pairs", context => compare(context, bytePairs(signed)));
        }
    }
}
test("binary32 rounding", context => compare(context, rounding()));

test("the power of a float is that of JavaScript, rounded for float32", () => {
    const output = compile(
        {
            "main.ts": `
        export function double(a: float64, b: float64): float64 { return a ** b; }
        export function single(a: float32, b: float32): float32 { return a ** b; }
        export function sign(a: float64): float64 { return (-a) ** 2 + -(a ** 2) * (2 ** a) ** 2; }
    `,
        },
        { names: ["double", "single", "sign"] },
    );
    exercise(
        output,
        `
        for (const a of [0, 0.5, 1, 2, 3, 10, -2, Infinity]) for (const b of [0, 0.5, -1, 2, 3, 31.5]) {
            assert.ok(Object.is(api.double(a, b), a ** b));
            assert.ok(Object.is(api.single(a, b), Math.fround(a ** b)));
        }
        assert.equal(api.sign(3), 9 - 9 * 64);
    `,
    );
});

// These fields belong to the JavaScript error object. The shared set compares its message and all values.
function nativeFaults({ source, calls }) {
    const failures = calls.filter(row => row.throws !== undefined);
    const names = [...new Set(failures.map(row => row.call))];
    const output = compile({ "main.ts": source }, { names });
    const checks = failures.map(({ call, with: args }) => {
        const native = args.map(x => (x.integer === undefined ? (x.float ?? x) : x.integer + "n")).join(", ");
        return `assert.throws(() => api.${call}(${native}), faults.${call});`;
    });
    exercise(
        output,
        `
        const faults = {
            small: { category: "Overflow", operation: "Convert" },
            wide: { category: "ConversionRange", operation: "Convert" },
            safe: { category: "Overflow", operation: "Add" },
            divide: { category: "ZeroDivisor", operation: "Divide" },
            div: { category: "ZeroDivisor", operation: "Divide" },
            rem: { category: "ZeroDivisor", operation: "Remainder" },
            strict: { category: "Overflow", operation: "Divide" },
            exact: { category: "Overflow", operation: "Power" },
            left: { category: "ShiftRange", operation: "ShiftLeft" },
            fill: { category: "ShiftRange" }
        };
        ${checks.join("\n")}
    `,
    );
}

test("numeric failures retain their categories and operations", async () => {
    nativeFaults((await examples("numbers/conversions/destination-interval"))["wide-and-narrow"]);
    for (const signed of [true, false]) {
        for (const width of [8, 16, 32, 64]) {
            nativeFaults(integer(width, signed));
            nativeFaults(powers(width, signed));
        }
        nativeFaults(bytePairs(signed));
    }
});
