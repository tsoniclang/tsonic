import { BasicType, ClassType, FunctionAst, ListType, RecordType, TypeAst, TypeReference } from "common:ast";
import { join } from "common:text";
type Text = { text: string, types: TypeReference[] };
function printer(type: TypeAst): Text {
    if (is<BasicType>(type)) return { text: "x => `${x}`", types: [] };
    if (is<ListType>(type)) return { text: `<E>(x) => { let all = "["; for (const e of x) all += print<E>(e) + ","; return all + "]"; }`, types: [type.element] };
    let parts: string[] = [];
    if (is<RecordType>(type)) for (const field of type.fields) parts.push(`"${field.name}=" + print(x.${field.name}) + ";"`);
    if (is<ClassType>(type)) for (const field of type.fields) parts.push(`"${field.name}=" + print(x.${field.name}) + ";"`);
    if (parts.len() === 0) throw new Error("this type cannot be printed");
    return { text: `x => "{" + ${parts.join(" + ")} + "}"`, types: [] };
}
function print<T>(value: T): string { return code<(x: T) => string>(printer(ast<T>()))(value); }
function send<T extends Send>(t: T): void {}
class Box<T> {
    value: T;
    constructor(value: owned<T>) { this.value = move(value); }
    show(): string { return print<T>(this.value); }
}
export function run(): int32 {
    const f = code<() => int32>({ text: "() => { send<Box<string[]>>(new Box<string[]>([])); return 2; }", types: [] });
    return f();
}