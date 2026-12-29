import { FunctionAst, TypeAst, TypeReference } from "foreign";
import * as n from "g"; import type { S } from "g";
export function run(s: S): int32 { return code<(s: S) => int32>({ text: "s => n.other()", types: [] })(s); }