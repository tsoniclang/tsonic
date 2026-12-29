import { Index } from "common:index";
const squares = [0, 1, 4, 9, 16];
const table: uint8[2][3] = [[1, 2, 3], [4, 5, 6]];
export function run(i: Index<5>): int32 { return i.of(squares) + int32(table[1][2]); }