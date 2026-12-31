import { ast } from "lang:ast";
import { type TypeAst, type FunctionAst, TypeReference, RecordType } from "common:ast";

function size(t: TypeAst): uint32 {
    if (is<RecordType>(t)) {
        return t.fields.len();
    }
    return 0;
}

const count = size(ast<{ x: int32; y: int32; z: int32 }>());

export function main(): void {
    const n: uint32 = /+++/p;
    if (n !== 3) {
        throw new Error("The package grammar did not run");
    }
    if (count !== n) {
        throw new Error("Library call after literal");
    }
}
