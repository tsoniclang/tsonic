import { comptime, where } from "lang:comptime";
function checked(n: uint8): boolean { if (n === 0) { throw new Error("missing"); } return n <= 12; }
type Month = uint8 & where<checked, _>;
export function run(n: uint8): string {
    try { const m = Month(n); return `${m}`; }
    catch (error) { return error.message; }
}
