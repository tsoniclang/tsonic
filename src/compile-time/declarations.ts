import type { FunctionExport, Nullary, Unary } from "../source/declarations.js";

export type OperandControl = FunctionExport<readonly [Unary]>;
export type CompileTimeRequest = FunctionExport<readonly [Unary, Nullary]>;
