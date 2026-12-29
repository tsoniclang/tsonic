import { BasicType, FunctionAst, RecordType, TypeAst, TypeReference } from "common:ast";
class Column { readonly name: string; readonly type: TypeReference; constructor(name: string, type: TypeReference) { this.name = name; this.type = type; } }
function columns(type: TypeAst): Column[] {
    let all: Column[] = [];
    if (is<RecordType>(type)) for (const field of type.fields) all.push(new Column(field.name, field.type));
    return move(all);
}
function names(list: Column[]): string {
    let all = "";
    for (const column of list) {
        const type = ast(column.type);
        all += column.name + (is<BasicType>(type) ? "=" + type.name : "") + ";";
    }
    return all;
}
const answer: string = comptime(names(columns(ast<{ b: string, a: int32[], c: uint8 }>())));
export function run(): string { return answer; }