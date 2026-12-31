import { comptime, where } from "lang:comptime";
function isPowerOfTwo(n: uint32): boolean {
    return n !== 0 && (n & (n - 1)) === 0;
}
function fft<N extends comptime<uint32> & where<isPowerOfTwo, N>>(data: float32[N]): uint32 {
    return N;
}
function relay<N extends comptime<uint32>>(data: float32[N]): uint32 {
    return fft<N>(data);
}
export function run(): uint32 {
    const row: float32[6] = [1, 2, 3, 4, 5, 6];
    return relay<6>(row);
}
