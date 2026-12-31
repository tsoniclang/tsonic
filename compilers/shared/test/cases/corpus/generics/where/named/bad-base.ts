import { comptime, where } from "lang:comptime";
function yes(n: uint8[]): boolean { return true; }
type One = uint8[] & where<yes, _>;
