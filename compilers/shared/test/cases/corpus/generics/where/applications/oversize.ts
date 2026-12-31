import { comptime, where } from "lang:comptime";
function tileFits(side: uint32): boolean {
    return side > 0 && side <= 16 && (side & (side - 1)) === 0;
}
function area<N extends comptime<uint32>>(): uint32 { return N * N; }
function blur<Side extends comptime<uint32> & where<tileFits, Side>>(): uint32 {
    const values = new float32[area<Side>]();
    let count: uint32 = 0;
    for (const value of values) { count += 1; }
    return count;
}
export function run(): uint32 { return blur<32>(); }
