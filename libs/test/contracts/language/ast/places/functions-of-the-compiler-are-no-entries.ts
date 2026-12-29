import { BasicType, FunctionAst, TypeAst, TypeReference } from "common:ast";
import { byteCount } from "common:text";
class Pair { a: TypeAst; constructor(a: owned<TypeAst>) { this.a = move(a); } }
export function given(): TypeAst { return ast<int32>(); }
export function taken(type: TypeAst): uint32 { return is<BasicType>(type) ? type.name.byteCount() : 0; }
export function inside(pairs: Pair[]): uint32 { return pairs.len(); }
export function called(test: ast<(x: int32) => boolean>): uint32 { return 1; }
export function run(): uint32 { return comptime(taken(given())); }