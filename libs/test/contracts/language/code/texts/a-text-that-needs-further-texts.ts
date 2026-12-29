import { BasicType, FunctionAst, ListType, RecordType, TypeAst, TypeReference } from "common:ast";
import { join } from "common:text";
function printer(type: TypeAst): { text: string, types: TypeReference[] } {
    if (is<BasicType>(type) && type.name === "string") return { text: "x => x", types: [] };
    if (is<ListType>(type)) {
        return { text: `<E>(x) => { let all = "["; for (const e of x) all += print<E>(e) + ","; return all + "]"; }`, types: [type.element] };
    }
    if (is<RecordType>(type)) {
        let parts: string[] = [];
        for (const field of type.fields) parts.push(`"${field.name}=" + print(x.${field.name}) + ";"`);
        return { text: `x => "{" + ${parts.join(" + ")} + "}"`, types: [] };
    }
    throw new Error("this type cannot be printed");
}

function print<T>(value: T): string {
    const write = code<(x: T) => string>(printer(ast<T>()));
    return write(value);
}

export function run(): string {
    return print<{ name: string, tags: string[] }>({ name: "Ada", tags: ["x", "y"] });
}