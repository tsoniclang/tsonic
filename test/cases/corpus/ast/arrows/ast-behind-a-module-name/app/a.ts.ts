import { FunctionAst, TypeAst, TypeReference } from "foreign";
import * as p from "./p.ts";
import { Quote as Named } from "./p.ts";
import { named } from "./p.ts";
function first(test: p.Quote<(x: int32) => boolean>): uint32 { return comptime(test.inputs.len()); }
function second(test: Named<(x: int32) => boolean>): uint32 { return comptime(test.inputs.len()); }
function third(test: p.ast<(x: int32) => boolean>): uint32 { return comptime(test.inputs.len()); }
function other(test: p.None<(x: int32) => boolean>): void {}
export function run(): void { first(1); second(1); third(1); }