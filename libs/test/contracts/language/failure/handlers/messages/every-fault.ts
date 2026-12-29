import { add } from "common:checked";
function fault(kind: int32, zero: int32, i: uint32): string {
    try {
        const small: int32[2] = [1, 2];
        if (kind === 0) return shown(small[i]);
        if (kind === 1) return shown(1 / zero);
        if (kind === 2) return shown(int32(uint8(float64(zero) - 1.0)));
        if (kind === 3) return shown(1 << i);
        if (kind === 4) return shown(add(2147483647, add(zero, 1)));
        throw new Error("own");
    } catch (error) { return error.message; }
}
function shown(n: int32): string { return "none"; }
const index = comptime(fault(0, 0, 40));
const divisor = comptime(fault(1, 0, 40));
const range = comptime(fault(2, 0, 40));
const shift = comptime(fault(3, 0, 40));
const overflow = comptime(fault(4, 0, 40));
const own = comptime(fault(5, 0, 40));
const right: uint32 = comptime(index === "The index is out of range" && divisor === "Division by zero" && range === "The value does not fit the type"
    && shift === "The shift count is out of range" && overflow === "The result does not fit the type" && own === "own" ? 0 : 9);
export function run(n: int32[1]): int32 { return n[right]; }
export function text(kind: int32): string { return kind === 0 ? index : kind === 1 ? divisor : kind === 2 ? range : kind === 3 ? shift : kind === 4 ? overflow : own; }
export function texted(kind: int32): string { return fault(kind, 0, 40); }