import { Allocation } from "common:allocation";
import { unsafe } from "lang:unsafe";

export function main(): void {
    const first = new Allocation<uint32>(41);
    const alias = first;
    const other = new Allocation<uint32>(41);
    const observed: uint32 = unsafe(() => alias.value());
    const same = first.ptrEq(alias) && !first.ptrEq(other);
    const x = unsafe(() => first.release());
    const y = unsafe(() => other.release());
    if (!same || x !== observed || y !== 41) throw new Error("Identity or transfer");
}
