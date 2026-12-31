import { comptime, where } from "lang:comptime";
function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;
import { base as raw } from "lang:comptime";
function read<K extends raw<uint8>>(k: K): uint32 { return uint32(raw(k)); }
export function run(): uint32 { return read(Month(6)); }
