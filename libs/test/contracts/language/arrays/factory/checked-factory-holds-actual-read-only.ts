import { Index } from "common:index";
function tryIndex<N extends comptime<uint32>>(n: uint32): Index<N> | null {
    try { return Index.from<N>(n); } catch { return null; }
}
function touch(first: mut<uint32>, second: Index<2> | null): uint32 {
    first += 1;
    if (second === null) return first;
    const numbers: uint32[2] = [3, 7];
    return 10 * first + second.of(numbers);
}
export function run(input: uint32): uint32 {
    let value: uint32 = 5;
    return touch(value, tryIndex<2>(input));
}