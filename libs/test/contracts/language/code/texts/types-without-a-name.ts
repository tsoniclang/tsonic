import { FunctionAst, RecordType, TypeAst, TypeReference } from "common:ast";
type Pair = { first: int32[], second: { n: int32 } };

function count(items: int32[]): uint32 { return items.len(); }

function both(type: TypeAst): { text: string, types: TypeReference[] } {
    if (!is<RecordType>(type) || type.fields.len() !== 2) throw new Error("a pair has two fields");
    return { text: "<A, B>(x) => { const a: borrow<A> = x.first; const b: borrow<B> = x.second; return `${count(a)} ${b.n}`; }",
        types: [type.fields[0].type, type.fields[1].type] };
}

export function run(): string {
    const write = code<(x: Pair) => string>(both(ast<Pair>()));
    return write({ first: [4, 5], second: { n: 7 } });
}