import { seed } from "./seed";

export type Integers = int8 | uint8 | int16 | uint16 | int32 | uint32 | int64 | uint64 | int128 | uint128;
// Extract a string or an integer key from a record before using it as a key.
export type Key = string | boolean | Integers;

// Two words of state. Mix one scalar at a time without an encoding buffer.
function rotate(v: uint32, count: uint32): uint32 {
    return (v << count) | (v >> (32 - count));
}

class Mixer {
    private a: uint32;
    private b: uint32;

    constructor(key: uint64) {
        this.a = uint32(key);
        this.b = uint32(key >> 32);
    }

    mix(this: mut<Mixer>, n: uint32): void {
        this.a += n;
        this.b ^= this.a;
        this.a = rotate(this.a, 20) + this.b;
        this.b = rotate(this.b, 9) ^ this.a;
        this.a = rotate(this.a, 27) + this.b;
        this.b = rotate(this.b, 19);
    }

    finish(this: mut<Mixer>): uint32 {
        this.mix(128);
        this.mix(0);
        return this.a ^ this.b;
    }
}

export function keyed(text: string, key: uint64): uint32 {
    let state = new Mixer(key);
    for (const scalar of text) state.mix(scalar.code);
    return state.finish();
}

export function hash(text: string): uint32 { return keyed(text, seed()); }

export function hash(bit: boolean): uint32 {
    return hash(bit ? uint32(1) : uint32(0));
}

function limb(n: uint32, value: uint32): uint32 {
    return (n ^ value) * 16777619;
}

function finish(n: uint32): uint32 {
    const mixed = (n ^ (n >> 16)) * 2246822519;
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
