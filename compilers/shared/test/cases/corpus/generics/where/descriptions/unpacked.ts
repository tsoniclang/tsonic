import { comptime, where } from "lang:comptime";
import { TypeAst, TypeReference, FunctionAst, BasicType, ClassType, RecordType } from "foreign";
import { Plain } from "lang:capabilities";
function isPacked(t: TypeAst): boolean { return is<BasicType>(t); }
function upload<T extends Plain & where<isPacked, T>>(): boolean { return true; }
export function run(): boolean { return upload<{ x: uint32 }>(); }
