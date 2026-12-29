import { Set } from "common:collections";

export function main(): void {
    let seen = new Set<uint128>();
    const high: uint128 = 79228162514264337593543950337;
    if (!seen.insert(high) || seen.insert(high)) {
        throw new Error("Duplicate");
    }
    seen.insert(1);
    seen.reserve(100);
    if (!seen.remove(high) || seen.remove(high) || !seen.contains(1)) {
        throw new Error("Missing");
    }
    seen.insert(high);
    let last: uint128 = 0;
    for (const value of seen) {
        last = value;
    }
    if (last !== high || seen.len() !== 2) {
        throw new Error("Reinsert");
    }
    seen.clear();
}
