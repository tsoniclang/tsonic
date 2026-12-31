import { comptime, where } from "lang:comptime";
import { TypeAst, TypeReference, FunctionAst, BasicType, ClassType, RecordType } from "foreign";
function record(t: TypeAst): boolean { return is<RecordType>(t) && t.fields[0].name === "x"; }
function check<T extends where<record, { x: T }>>(): boolean { return true; }
export function run(): boolean { return check<int32>(); }
