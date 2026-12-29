import { FieldAst, FunctionAst, RecordType, TypeAst, TypeReference } from "common:ast";
function take(type: owned<RecordType>): FieldAst[] { const { fields } = move(type); return move(fields); }