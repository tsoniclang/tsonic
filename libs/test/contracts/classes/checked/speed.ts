import {
    add,
    subtract,
    multiply,
    divide,
    remainder,
    negate,
    power,
    shiftLeft,
    toInt8,
    toUint128,
} from "common:checked";

export function sample(n: uint32): uint32 {
    let sum: uint32 = 0;
    for (let i: uint32 = 1; i <= n; i += 1) {
        sum = add(sum, i);
    }
    return sum;
}

export function main(): void {
    const observed = sample(32);
    if (observed !== 528) {
        throw new Error("Unexpected result");
    }
}
