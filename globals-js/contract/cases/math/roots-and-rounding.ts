// Owns the math cases for roots, rounding, sign, trunc, floor and ceil.
import { Math } from "js:globals";
import { console } from "js:globals";

function isNegativeZero(x: float64): boolean {
    return x === 0.0 && 1.0 / x < 0.0;
}

function checkRoundEdges(): void {
    const ok =
        isNegativeZero(Math.round(-0.5)) &&
        Math.round(2.5) === 3.0 &&
        Math.round(-2.5) === -2.0 &&
        Math.round(0.49999999999999994) === 0.0 &&
        Math.round(4503599627370497.0) === 4503599627370497.0;
    if (!ok) {
        console.log("round edge cases failed");
    }
}

export function main(): void {
    checkRoundEdges();

    const nan = Math.sqrt(-1.0);
    console.log(`sqrt(-1) is NaN: ${nan !== nan}`);
    console.log(`round(2.25): ${Math.round(2.25)}`);
    console.log(`sign(-0) is negative zero: ${isNegativeZero(Math.sign(-0.0))}`);
    console.log(`sign(0): ${Math.sign(0.0)}`);
    console.log(`sign(0.25): ${Math.sign(0.25)}`);
    console.log(`sign(-0.25): ${Math.sign(-0.25)}`);
    console.log(`trunc(-0) is negative zero: ${isNegativeZero(Math.trunc(-0.0))}`);
    console.log(`trunc(0.25): ${Math.trunc(0.25)}`);
    console.log(`trunc(-0.25) is negative zero: ${isNegativeZero(Math.trunc(-0.25))}`);
    console.log(`floor(-1.2): ${Math.floor(-1.2)}`);
    console.log(`ceil(-1.2): ${Math.ceil(-1.2)}`);
    console.log(`floor(-2.7): ${Math.floor(-2.7)}`);
    console.log(`ceil(-2.7): ${Math.ceil(-2.7)}`);
}
