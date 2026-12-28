import { Math } from "js:globals";
import { console } from "js:globals";

function isNegativeZero(x: float64): boolean {
    return x === 0.0 && 1.0 / x < 0.0;
}

export function main(): void {
    const nan = Math.sqrt(-1.0);
    const minLeftNaN = Math.min(1.0, nan);
    const minRightNaN = Math.min(nan, 1.0);
    const maxLeftNaN = Math.max(1.0, nan);
    const maxRightNaN = Math.max(nan, 1.0);
    const minAB = Math.min(0.0, -0.0);
    const minBA = Math.min(-0.0, 0.0);
    const maxAB = Math.max(0.0, -0.0);
    const maxBA = Math.max(-0.0, 0.0);
    console.log(`min(1, NaN) is NaN: ${minLeftNaN !== minLeftNaN}`);
    console.log(`min(NaN, 1) is NaN: ${minRightNaN !== minRightNaN}`);
    console.log(`max(1, NaN) is NaN: ${maxLeftNaN !== maxLeftNaN}`);
    console.log(`max(NaN, 1) is NaN: ${maxRightNaN !== maxRightNaN}`);
    console.log(`min(0, -0) is negative zero: ${minAB === 0.0 && 1.0 / minAB < 0.0}`);
    console.log(`min(-0, 0) is negative zero: ${minBA === 0.0 && 1.0 / minBA < 0.0}`);
    console.log(`max(0, -0) is positive zero: ${maxAB === 0.0 && 1.0 / maxAB > 0.0}`);
    console.log(`max(-0, 0) is positive zero: ${maxBA === 0.0 && 1.0 / maxBA > 0.0}`);
    console.log(`round(-0.5) is negative zero: ${isNegativeZero(Math.round(-0.5))}`);
    console.log(`round(0.5): ${Math.round(0.5)}`);
    console.log(`round(1.5): ${Math.round(1.5)}`);
    console.log(`round(-1.5): ${Math.round(-1.5)}`);
    console.log(`round(2.5): ${Math.round(2.5)}`);
}
