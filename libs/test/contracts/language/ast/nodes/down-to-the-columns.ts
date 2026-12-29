import { FunctionAst, RecordType, TypeAst, TypeReference } from "common:ast";
import { join } from "common:text";
function columns(type: TypeAst, before: string): string[] {
    let all: string[] = [];
    if (!is<RecordType>(type)) throw new Error("a row has to be a record");
    for (const field of type.fields) {
        const inner = ast(field.type);
        if (is<RecordType>(inner)) {
            for (const name of columns(inner, before + field.name + "_")) all.push(name);
        } else {
            all.push(before + field.name);
        }
    }
    return move(all);
}
type Address = { city: string, street: string };
type User = { name: string, address: Address };
const names: string[] = comptime(columns(ast<User>(), ""));
export function run(): string { return names.join(","); }