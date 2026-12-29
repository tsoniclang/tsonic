import { FunctionAst, RecordType, TypeAst, TypeReference } from "common:ast";
import { join } from "common:text";
type User = { name: string, age: int32 };

function printer(type: TypeAst): { text: string, types: TypeReference[] } {
    if (!is<RecordType>(type)) throw new Error("only records can be printed");
    let parts: string[] = [];
    for (const field of type.fields) parts.push(field.name + "=${x." + field.name + "};");
    return { text: "x => `" + parts.join("") + "`", types: [] };
}

function print<T>(value: T): string {
    const write = code<(x: T) => string>(printer(ast<T>()));
    return write(value);
}

export function run(): string {
    return print<User>({ name: "Ada", age: 36 });
}