import { arrays } from "./vector.mjs";

export function intersection(a, b) {
    return a.map((x, i) => x & b[i]);
}

export function leftShift(a, distance) {
    const count = typeof a[0] === "bigint" ? BigInt(distance) : distance;
    return a.map(x => x << count);
}

export function limitedSum(a, b, kind) {
    const result = new arrays[kind](a.length);
    const signed = kind < 4;
    const bits = 8 * result.BYTES_PER_ELEMENT;
    const range = bits === 64 ? 1n << BigInt(signed ? 63 : 64) : 2 ** (signed ? bits - 1 : bits);
    const min = signed ? -range : bits === 64 ? 0n : 0;
    const max = range - (bits === 64 ? 1n : 1);
    for (let i = 0; i < result.length; i++) {
        const sum = a[i] + b[i];
        result[i] = sum < min ? min : sum > max ? max : sum;
    }
    return result;
}
