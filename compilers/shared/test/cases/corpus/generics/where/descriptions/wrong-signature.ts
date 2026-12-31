import { comptime, where } from "lang:comptime";
import { TypeAst, TypeReference, FunctionAst, BasicType, ClassType, RecordType } from "foreign";
function test(n: int32): boolean { return n > 0; }
function check<T extends where<test, T>>(): boolean { return true; }
