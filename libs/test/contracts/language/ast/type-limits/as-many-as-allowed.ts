import { ClassType, FunctionAst, TypeAst, TypeReference } from "common:ast";
class Wide { a: uint8[1]; b: uint8[2]; c: uint8[3]; d: uint8[4]; e: uint8[5]; f: uint8[6]; g: uint8[7]; h: uint8[8]; i: uint8[9]; j: { k: uint8[10] };
    constructor() { this.a = new uint8[1](); this.b = new uint8[2](); this.c = new uint8[3](); this.d = new uint8[4](); this.e = new uint8[5](); this.f = new uint8[6](); this.g = new uint8[7](); this.h = new uint8[8](); this.i = new uint8[9](); this.j = { k: new uint8[10]() }; } }
function count(type: TypeAst): uint32 { return is<ClassType>(type) ? type.fields.len() : 0; }
export function run(): uint32 { return comptime(count(ast<Wide>())); }