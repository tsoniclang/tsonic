import { Math, Number } from "js:math";
import { console } from "js:console";

function expectClose(actual: float64, expected: float64, tolerance: float64, message: string): void {
    let distance = actual - expected;
    if (distance < 0.0) {
        distance = -distance;
    }
    if (!(distance <= tolerance)) {
        throw new Error(message);
    }
}

export function main(): void {
    console.assert(true);

    if (Math.abs(-7.5) !== 7.5 || Math.abs(7.5) !== 7.5) {
        throw new Error("Math.abs");
    }
    if (Math.LN10 !== 2.302585092994046 || Math.LN2 !== 0.6931471805599453) {
        throw new Error("Math logarithm constants");
    }
    if (Math.LOG10E !== 0.4342944819032518 || Math.LOG2E !== 1.4426950408889634) {
        throw new Error("Math exponential constants");
    }
    if (Math.SQRT1_2 !== 0.7071067811865476 || Math.SQRT2 !== 1.4142135623730951) {
        throw new Error("Math square-root constants");
    }
    if (Number.MIN_SAFE_INTEGER !== -9007199254740991.0) {
        throw new Error("Number.MIN_SAFE_INTEGER");
    }

    expectClose(Math.acos(0.0), 1.5707963267948966, 1e-12, "Math.acos");
    expectClose(Math.asin(1.0), 1.5707963267948966, 1e-12, "Math.asin");
    expectClose(Math.atan(1.0), 0.7853981633974483, 1e-12, "Math.atan");
    expectClose(Math.atan2(1.0, 1.0), 0.7853981633974483, 1e-12, "Math.atan2 quadrant");
    expectClose(Math.atan2(0.0, -1.0), 3.141592653589793, 1e-12, "Math.atan2 axis");
    expectClose(Math.cbrt(27.0), 3.0, 1e-12, "Math.cbrt positive");
    expectClose(Math.cbrt(-8.0), -2.0, 1e-12, "Math.cbrt negative");
    expectClose(Math.cos(Math.PI), -1.0, 1e-12, "Math.cos");
    expectClose(Math.cosh(1.0), 1.5430806348152437, 1e-12, "Math.cosh");
    expectClose(Math.exp(1.0), 2.718281828459045, 1e-12, "Math.exp");
    expectClose(Math.log(2.0), 0.6931471805599453, 1e-12, "Math.log");
    expectClose(Math.log10(1000.0), 3.0, 1e-12, "Math.log10");
    expectClose(Math.log2(32.0), 5.0, 1e-12, "Math.log2");
    expectClose(Math.sin(Math.PI / 2.0), 1.0, 1e-12, "Math.sin");
    expectClose(Math.sinh(1.0), 1.1752011936438014, 1e-12, "Math.sinh");
    expectClose(Math.tan(Math.PI / 4.0), 1.0, 1e-12, "Math.tan");
    expectClose(Math.tanh(1.0), 0.7615941559557649, 1e-12, "Math.tanh");

    console.log("math overloads ok");
}
