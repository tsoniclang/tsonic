import { Index } from "common:index";
function tryIndex<N extends comptime<uint32>>(n: uint32): Index<N> | null {
    try { return Index.from<N>(n); } catch { return null; }
}
const large = new uint64[4294967295]();
const empty: Index<0>[0] = [];
const nested: (Index<4>|null)[3] = [tryIndex<4>(3), tryIndex<4>(4), null];
const numbers: uint64[2] = comptime([0,9007199254740993]);export function main(): void {}