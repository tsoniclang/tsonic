import { comptime, where } from "lang:comptime";
function isPowerOfTwo(n: uint32): boolean {
    return n !== 0 && (n & (n - 1)) === 0;
}
function fft<N extends comptime<uint32> & where<isPowerOfTwo, N>>(data: float32[N]): uint32 {
    return N;
}
export function run(): uint32 {
    const a: float32[4] = [1, 2, 3, 4];
    return fft(a) + fft<4>(a);
}
