import { comptime, where } from "lang:comptime";
function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;
function input(): uint8 { return 0; }
export function run(): boolean {
    try { const m = Month(input()); return false; }
    catch (error) { return error.message === "isMonth(0) returned false"; }
}
