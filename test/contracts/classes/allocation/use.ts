import { Allocation } from "common:allocation";
import { unsafe } from "lang:unsafe";

export function main(): void {
    const first = unsafe(() => new Allocation<uint32, uint32>(7, 41));
    const alias = first;
    const other = unsafe(() => new Allocation<uint32, uint32>(8, 41));
    const observed: uint32 = unsafe(() => alias.value());
    const same = first.ptrEq(alias) && !first.ptrEq(other);
    const x = unsafe(() => first.take());
    const header: uint32 = unsafe(() => alias.header());
    const a = unsafe(() => alias.release());
    const y = unsafe(() => other.take());
    const b = unsafe(() => other.release());
    if (!same || x !== observed || y !== 41 || a !== 7 || b !== 8 || header !== a) {
        throw new Error("Allocation identity or ownership");
    }
}
