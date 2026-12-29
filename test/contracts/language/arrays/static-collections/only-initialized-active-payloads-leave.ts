import { Index } from "common:index";
const large = new uint64[4294967295]();
const empty: Index<0>[0] = [];
const nested: (Index<4>|null)[3] = [Index.from<4>(3), Index.from<4>(4), null];
const numbers: uint64[2] = comptime([0,9007199254740993]);export function main(): void {}