import { FunctionAst, TypeAst, TypeReference } from "common:ast";
function none(): TypeAst | null { return null; } export function run(): int32 { const x = comptime(none()); return 0; }