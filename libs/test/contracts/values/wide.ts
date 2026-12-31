import { add, subtract, toInt128, toUint128 } from "common:checked";
import { wrappingAdd, wrappingSubtract } from "lang:arithmetic";
import { int128, uint128 } from "lang:numbers";

function boundaries(low: int128, high: int128, all: uint128): void {
    if (`${low}` !== "-170141183460469231731687303715884105728") {
        throw new Error("minimum text");
    }
    if (`${high}` !== "170141183460469231731687303715884105727") {
        throw new Error("maximum text");
    }
    if (`${all}` !== "340282366920938463463374607431768211455") {
        throw new Error("unsigned text");
    }
    const top: uint128 = 1 << 127;
    if (uint128(low) !== top || int128(all) !== -1 || toInt128(all >> 1) !== high) {
        throw new Error("sign bit conversion");
    }
    if (top >> 63 !== 18446744073709551616 || low >> 127 !== -1) {
        throw new Error("wide shift");
    }
    const base: uint128 = 18446744073709551616;
    if (top / base !== 9223372036854775808 || all % base !== 18446744073709551615) {
        throw new Error("unsigned division");
    }
    if (low / 3 !== -56713727820156410577229101238628035242 || low % 3 !== -2) {
        throw new Error("signed division");
    }
    if (wrappingAdd(all, 1) !== 0 || wrappingSubtract(low, 1) !== high || wrappingAdd(high, 1) !== low) {
        throw new Error("wrap");
    }
    let failures: int32 = 0;
    try {
        add(all, 1);
    } catch {
        failures += 1;
    }
    try {
        subtract(low, 1);
    } catch {
        failures += 1;
    }
    try {
        add(high, 1);
    } catch {
        failures += 1;
    }
    try {
        toInt128(top);
    } catch {
        failures += 1;
    }
    try {
        toUint128(low);
    } catch {
        failures += 1;
    }
    if (failures !== 5) {
        throw new Error("checked overflow");
    }
}

export function main(): void {
    const low: int128 = -170141183460469231731687303715884105728;
    const high: int128 = 170141183460469231731687303715884105727;
    const all: uint128 = 340282366920938463463374607431768211455;
    boundaries(low, high, all);
}
