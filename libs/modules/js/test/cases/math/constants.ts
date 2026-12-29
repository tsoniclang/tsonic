import { Math, Number } from "js:math";
import { console } from "js:console";
export function main(): void {
    if (Math.PI !== 3.141592653589793 || Math.E !== 2.718281828459045) throw new Error("math constants");
    if (Number.MIN_VALUE <= 0.0 || Number.MAX_VALUE < 1e308) throw new Error("range");
    if (Number.EPSILON + 1.0 <= 1.0 || Number.MAX_SAFE_INTEGER !== 9007199254740991.0) throw new Error("precision");
    console.log("constants ok");
}
