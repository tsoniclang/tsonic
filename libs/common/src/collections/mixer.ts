import { wrappingAdd } from "lang:arithmetic";

function rotate(v: uint32, count: uint32): uint32 {
    return (v << count) | (v >> (32 - count));
}

export class Mixer {
    private a: uint32;
    private b: uint32;

    constructor(key: uint64) {
        this.a = uint32(key);
        this.b = uint32(key >> 32);
    }

    mix(this: mut<Mixer>, n: uint32): void {
        this.a = wrappingAdd(this.a, n);
        this.b ^= this.a;
        this.a = wrappingAdd(rotate(this.a, 20), this.b);
        this.b = rotate(this.b, 9) ^ this.a;
        this.a = wrappingAdd(rotate(this.a, 27), this.b);
        this.b = rotate(this.b, 19);
    }

    finish(this: mut<Mixer>): uint32 {
        this.mix(128);
        this.mix(0);
        return this.a ^ this.b;
    }
}
