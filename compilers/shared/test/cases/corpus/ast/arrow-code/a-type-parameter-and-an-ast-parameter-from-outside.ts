import { FunctionAst, TypeAst, TypeReference } from "foreign";
function where(test: ast<(item: uint32) => boolean>): void {}
function size<N extends comptime<uint32>>(): void { where(x => x < N); }
function again(test: ast<(item: uint32) => boolean>): void { where(x => x < test.inputs.len()); }