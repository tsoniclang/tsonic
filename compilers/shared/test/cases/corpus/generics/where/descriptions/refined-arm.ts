import { comptime, where } from "lang:comptime";
function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;
import { TypeAst, TypeReference, FunctionAst, BasicType, ClassType, RecordType } from "foreign";
import { RefinedType } from "foreign";
function refined(t: TypeAst): boolean { return is<RefinedType>(t); }
function check<T extends where<refined, T>>(): boolean { return true; }
export function run(): boolean { return check<Month>(); }
