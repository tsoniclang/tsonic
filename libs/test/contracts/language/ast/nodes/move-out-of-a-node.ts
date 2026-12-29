import { FieldAst, FunctionAst, RecordType, TypeAst, TypeReference } from "common:ast";
function take(type: owned<RecordType>): FieldAst[] { return move(type.fields); }