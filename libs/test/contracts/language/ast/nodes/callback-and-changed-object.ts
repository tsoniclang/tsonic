import { FieldAst, FunctionAst, RecordType, TypeAst, TypeReference } from "common:ast";
import { join } from "common:text";
class Names { all: string[]; constructor() { this.all = []; } }
function each(type: TypeAst, name: (field: FieldAst) => string): Names {
    let names = new Names();
    if (is<RecordType>(type)) for (const field of type.fields) names.all.push(name(field));
    return move(names);
}
const answer: string = comptime(each(ast<{ b: int32, a: string }>(), field => field.name + "!").all.join("+"));
export function run(): string { return answer; }