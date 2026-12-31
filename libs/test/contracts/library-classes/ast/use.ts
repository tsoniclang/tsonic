import { ast } from "lang:ast";
import { type TypeAst, type FunctionAst, TypeReference, BasicType, RecordType } from "common:ast";

type Pair = { second: uint64; first: uint64 };

function valid(t: TypeAst): boolean {
    if (!is<RecordType>(t) || t.fields.len() !== 2) {
        return false;
    }
    const a = t.fields[0].type;
    if (t.fields[0].name !== "first" || !a.same(t.fields[1].type)) {
        return false;
    }
    const item = ast(a);
    return is<BasicType>(item) && item.name === "uint64";
}

const accepted = valid(ast<Pair>());

export function main(): void {
    if (!accepted) {
        throw new Error("Field order or type identity changed");
    }
}
