import { comptime, where } from "lang:comptime";
function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;
import { base } from "lang:comptime";
type Small = base<uint8 | uint16>;
function read<K extends Small>(k: K): uint32 { return uint32(base(k)); }
function make<K extends Small>(k: K): K { return base(k); }
