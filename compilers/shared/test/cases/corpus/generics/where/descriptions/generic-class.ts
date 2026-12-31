import { comptime, where } from "lang:comptime";
import { TypeAst, TypeReference, FunctionAst, BasicType, ClassType, RecordType } from "foreign";
class Pair<T> {
    readonly a: origins<T, a>;
    readonly b: origins<T, b>;
    constructor(a: owned<T>, b: owned<T>) { this.a = move(a); this.b = move(b); }
}
function sameFields(t: TypeAst): boolean {
    return is<ClassType>(t) && t.fields[0].type.same(t.fields[1].type);
}
function test<T extends where<sameFields, T>>(): boolean { return true; }
export function run(): boolean { return test<Pair<uint8>>(); }
