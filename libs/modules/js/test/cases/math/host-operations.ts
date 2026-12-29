import { Math, Number } from "js:math";
import { console } from "js:console";
import { isFinite, isNaN } from "js:number";

export function main(): void {
    if (int32(-1) * int32(2) !== -2 || Math.clz32(0) !== 32) throw new Error("integer math");
    if (float64(float32(16777217.0)) !== 16777216.0) throw new Error("float32");
    if (Math.acosh(1.0) !== 0.0 || Math.asinh(0.0) !== 0.0 || Math.atanh(0.0) !== 0.0) throw new Error("hyperbolic");
    if (Math.log1p(0.0) !== 0.0 || Math.expm1(0.0) !== 0.0) throw new Error("small");
    if (!isNaN(Math.sqrt(-1.0)) || isFinite(Math.sqrt(-1.0))) throw new Error("NaN");
    if (Number.isInteger(0.5) || !Number.isSafeInteger(9007199254740991.0) || Number.isSafeInteger(9007199254740992.0)) throw new Error("integer");
    const sample = Math.random();
    if (sample < 0.0 || sample >= 1.0) throw new Error("range");
    console.log("numeric operations ok");
}
