import { Math, Number } from "js:math";

export function main(): void {
    if (Math.sqrt(9.0) !== 3.0 || Math.floor(1.75) !== 1.0) {
        throw new Error("math");
    }
    if (!Number.isInteger(2.0) || Number.isInteger(2.1)) {
        throw new Error("integer");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkMathConstants(): void {
    observe(Math.E);
    observe(Math.LN10);
    observe(Math.LN2);
    observe(Math.LOG10E);
    observe(Math.LOG2E);
    observe(Math.PI);
    observe(Math.SQRT1_2);
    observe(Math.SQRT2);
}

function checkMathAbs(x: float64): void {
    Math.abs(x);
}
function checkMathCeil(x: float64): void {
    Math.ceil(x);
}
function checkMathFloor(x: float64): void {
    Math.floor(x);
}
function checkMathTrunc(x: float64): void {
    Math.trunc(x);
}
function checkMathRound(x: float64): void {
    Math.round(x);
}
function checkMathSign(x: float64): void {
    Math.sign(x);
}
function checkMathSqrt(x: float64): void {
    Math.sqrt(x);
}
function checkMathCbrt(x: float64): void {
    Math.cbrt(x);
}
function checkMathHypot(): void {
    Math.hypot();
}
function checkMathMin(): void {
    Math.min();
}
function checkMathMax(): void {
    Math.max();
}
function checkMathPow(x: float64, y: float64): void {
    Math.pow(x, y);
}
function checkMathExp(x: float64): void {
    Math.exp(x);
}
function checkMathLog(x: float64): void {
    Math.log(x);
}
function checkMathLog2(x: float64): void {
    Math.log2(x);
}
function checkMathLog10(x: float64): void {
    Math.log10(x);
}
function checkMathSin(x: float64): void {
    Math.sin(x);
}
function checkMathCos(x: float64): void {
    Math.cos(x);
}
function checkMathTan(x: float64): void {
    Math.tan(x);
}
function checkMathAsin(x: float64): void {
    Math.asin(x);
}
function checkMathAcos(x: float64): void {
    Math.acos(x);
}
function checkMathAtan(x: float64): void {
    Math.atan(x);
}
function checkMathAtan2(y: float64, x: float64): void {
    Math.atan2(y, x);
}
function checkMathSinh(x: float64): void {
    Math.sinh(x);
}
function checkMathCosh(x: float64): void {
    Math.cosh(x);
}
function checkMathTanh(x: float64): void {
    Math.tanh(x);
}
function checkMathAcosh(x: float64): void {
    Math.acosh(x);
}
function checkMathAsinh(x: float64): void {
    Math.asinh(x);
}
function checkMathAtanh(x: float64): void {
    Math.atanh(x);
}
function checkMathClz32(x: int32): void {
    Math.clz32(x);
}
function checkMathExpm1(x: float64): void {
    Math.expm1(x);
}
function checkMathLog1p(x: float64): void {
    Math.log1p(x);
}
function checkMathRandom(): void {
    Math.random();
}

function checkNumberConstants(): void {
    observe(Number.EPSILON);
    observe(Number.MAX_VALUE);
    observe(Number.MIN_VALUE);
    observe(Number.MAX_SAFE_INTEGER);
    observe(Number.MIN_SAFE_INTEGER);
}

function checkNumberIsInteger(value: float64): void {
    Number.isInteger(value);
}
function checkNumberIsSafeInteger(value: float64): void {
    Number.isSafeInteger(value);
}
