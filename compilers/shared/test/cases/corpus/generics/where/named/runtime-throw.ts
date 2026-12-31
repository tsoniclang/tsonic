import { comptime, where } from "lang:comptime";
function allowed(n: int32): boolean { if (n < 1) { throw new Error("positive only"); } return true; }
type Positive = int32 & where<allowed, _>;
export function run(n: int32): string {
    try { return `${Positive(n)}`; }
    catch (error) { return error.message; }
}
