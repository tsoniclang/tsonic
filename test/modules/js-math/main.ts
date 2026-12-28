import { Math, Number } from "js:math";

export function main(): void {
    if (Math.sqrt(9.0) !== 3.0 || Math.floor(1.75) !== 1.0) throw new Error("math");
    if (!Number.isInteger(2.0) || Number.isInteger(2.1)) throw new Error("integer");
}
