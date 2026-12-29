import { FunctionAst, RecordType, TypeAst, TypeReference } from "common:ast";
function clear(type: mut<RecordType>): void { type.fields.clear(); }