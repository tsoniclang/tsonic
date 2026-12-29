import { ClassType, FunctionAst, TypeAst, TypeReference } from "common:ast";
class Secret { a: int32; private key: string; constructor(a: int32) { this.a = a; this.key = "k"; } }
class Dropped { a: int32; constructor(a: int32) { this.a = a; } @drop end(this: mut<Dropped>): void {} }
class Finished { a: int32; constructor(a: int32) { this.a = a; } @finish end(this: owned<Finished>): void {} }
function flags(type: TypeAst): string {
    if (!is<ClassType>(type)) return "?";
    return `${type.fields.len()}` + (type.hidden ? " hidden" : "") + (type.drop ? " drop" : "") + (type.finish ? " finish" : "") + ";";
}
const answer: string = comptime(flags(ast<Secret>()) + flags(ast<Dropped>()) + flags(ast<Finished>()));
export function run(): string { return answer; }