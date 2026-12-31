import { ast } from "lang:ast";
import { type TypeAst, type FunctionAst, TypeReference, RecordType } from "common:ast";

function erase(t: TypeAst): boolean {
    if (is<RecordType>(t)) {
        t.fields.clear();
    }
    return true;
}

const result = erase(ast<{ value: int32 }>());
