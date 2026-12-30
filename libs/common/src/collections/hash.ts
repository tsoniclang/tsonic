import { wrappingMultiply } from "lang:arithmetic";
import { seed, keyed } from "./seed";

export { keyed } from "./seed";

export type Integers = int8 | uint8 | int16 | uint16 | int32 | uint32 | int64 | uint64 | int128 | uint128;
// Extract a string or an integer key from a record before using it as a key.
export type Key = string | boolean | Integers;

export function hash(text: string): uint32 {
    return keyed(text, seed());
}

export function hash(bit: boolean): uint32 {
    return hash(bit ? uint32(1) : uint32(0));
}

function limb(n: uint32, value: uint32): uint32 {
    return wrappingMultiply(n ^ value, 16777619);
}

function finish(n: uint32): uint32 {
    const mixed = wrappingMultiply(n ^ (n >> 16), 2246822519);
    return mixed ^ (mixed >> 13);
}

export function hash(value: int8): uint32 {
    return hash(uint8(value));
}

export function hash(value: uint8): uint32 {
    const h0 = limb(2166136261, uint32(value));
    return finish(h0);
}

export function hash(value: int16): uint32 {
    return hash(uint16(value));
}

export function hash(value: uint16): uint32 {
    const h0 = limb(2166136261, uint32(value));
    return finish(h0);
}

export function hash(value: int32): uint32 {
    return hash(uint32(value));
}

export function hash(value: uint32): uint32 {
    const h0 = limb(2166136261, value);
    return finish(h0);
}

export function hash(value: int64): uint32 {
    return hash(uint64(value));
}

export function hash(value: uint64): uint32 {
    const h0 = limb(2166136261, uint32(value));
    const h32 = limb(h0, uint32(value >> 32));
    return finish(h32);
}

export function hash(value: int128): uint32 {
    return hash(uint128(value));
}

export function hash(value: uint128): uint32 {
    const h0 = limb(2166136261, uint32(value));
    const h32 = limb(h0, uint32(value >> 32));
    const h64 = limb(h32, uint32(value >> 64));
    const h96 = limb(h64, uint32(value >> 96));
    return finish(h96);
}
