import { comptime, where } from "lang:comptime";
import { TypeAst, TypeReference, FunctionAst, BasicType, ClassType, RecordType } from "foreign";
function matches(name: string, t: TypeAst): boolean {
    return is<BasicType>(t) && t.name === name;
}
function test<Name extends comptime<string>, T extends where<matches, Name, T>>(): uint32 { return 9; }
export function run(): uint32 { return test<"uint8", uint16>(); }
