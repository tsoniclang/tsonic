import { BasicType, FunctionAst, ListType, TypeAst, TypeReference } from "common:ast";
type Text = { text: string, types: TypeReference[] };
function printer(type: TypeAst): Text {
    if (is<BasicType>(type)) return { text: "x => nope", types: [] };
    if (is<ListType>(type)) return { text: "<E>(x) => { let all = ''; for (const e of x) all += print<E>(e); return all; }", types: [type.element] };
    return { text: "x => ''", types: [] };
}
export function print<T>(value: T): string { return code<(x: T) => string>(printer(ast<T>()))(value); }
function other(): string { return print<string>("a"); }
export function run(): string { return print<int32>(1) + print<int64>(2) + other(); }