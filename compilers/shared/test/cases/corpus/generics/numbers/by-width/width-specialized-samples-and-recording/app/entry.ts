import { Microphone } from "./fixtures.js";
import { readSamples } from "./samples.js";
class Samples {
    first: float32; second: float32; third: float32;
    constructor(a: float32, b: float32, c: float32) {
        this.first = a; this.second = b; this.third = c;
    }
}
export function blocks(m: mut<Microphone>): Samples {
    const a = readSamples<4>(m);
    const b = readSamples<4>(m);
    const c = readSamples<8>(m);
    return new Samples(a[0], b[0], c[0]);
}
export function large(m: mut<Microphone>): float32 {
    const a = readSamples<1024>(m);
    const b = readSamples<1024>(m);
    return b[0] - a[0];
}
function ordinary(n: int32): int32 { return n; }
export function runtime(n: int32): int32 { return ordinary(4) + ordinary(n); }
export function sampled(): boolean {
    let a = new Microphone();
    const block = blocks(a);
    if (block.first !== 1 || block.second !== 5 || block.third !== 9 || a.count !== 16) return false;
    let b = new Microphone();
    return large(b) === 1024 && b.count === 2048;
}