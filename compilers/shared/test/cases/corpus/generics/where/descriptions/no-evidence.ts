import { comptime, where } from "lang:comptime";
import { TypeAst, TypeReference, FunctionAst, BasicType, ClassType, RecordType } from "foreign";
function isFlat(t: TypeAst): boolean { return is<BasicType>(t) && t.name === "uint8"; }
function save<T extends where<isFlat, T>>(row: T): boolean { row.clone(); return true; }
export function run(): boolean { return save<uint8>(1); }
