import { recurse, sum, width } from "./library.js";
export function early(): int32 { return comptime(sum(6)) + comptime(recurse(6)); }
export function live(n: int32): int32 { return sum(n) + recurse(n); }
export function small(): uint32 { return width<4>(); }
export function large(): uint32 { return width<8>(); }