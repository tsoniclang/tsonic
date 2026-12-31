import { base } from "lang:comptime";
import { wrappingMultiply } from "lang:arithmetic";
import { seed, keyed } from "./seed";

export { keyed } from "./seed";

export type Integers = int8 | uint8 | int16 | uint16 | int32 | uint32 | int64 | uint64 | int128 | uint128;
// Extract a string or an integer key from a record before using it as a key.
export type Key = base<string | boolean | Integers>;

export function hash<K extends Key>(key: K): uint32 {
    return hashScalar(base(key));
}

function hashScalar(text: string): uint32 {
    return keyed(text, seed());
}

function hashScalar(bit: boolean): uint32 {
    return hashScalar(bit ? uint32(1) : uint32(0));
}

function limb(n: uint32, value: uint32): uint32 {
    return wrappingMultiply(n ^ value, 16777619);
}

function finish(n: uint32): uint32 {
    const mixed = wrappingMultiply(n ^ (n >> 16), 2246822519);
    return mixed ^ (mixed >> 13);
}

function hashScalar(value: int8): uint32 {
    return hashScalar(uint8(value));
}

function hashScalar(value: uint8): uint32 {
    const h0 = limb(2166136261, uint32(value));
    return finish(h0);
}

function hashScalar(value: int16): uint32 {
    return hashScalar(uint16(value));
}

function hashScalar(value: uint16): uint32 {
    const h0 = limb(2166136261, uint32(value));
    return finish(h0);
}

function hashScalar(value: int32): uint32 {
    return hashScalar(uint32(value));
}

function hashScalar(value: uint32): uint32 {
    const h0 = limb(2166136261, value);
    return finish(h0);
}

function hashScalar(value: int64): uint32 {
    return hashScalar(uint64(value));
}

function hashScalar(value: uint64): uint32 {
    const h0 = limb(2166136261, uint32(value));
    const h32 = limb(h0, uint32(value >> 32));
    return finish(h32);
}

function hashScalar(value: int128): uint32 {
    return hashScalar(uint128(value));
}

function hashScalar(value: uint128): uint32 {
    const h0 = limb(2166136261, uint32(value));
    const h32 = limb(h0, uint32(value >> 32));
    const h64 = limb(h32, uint32(value >> 64));
    const h96 = limb(h64, uint32(value >> 96));
    return finish(h96);
}
