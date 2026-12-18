import type { FunctionExport, Nullary, Unary } from "../source/declarations.js";

export type ContextControl = FunctionExport<readonly [Nullary, Unary]>;
export type SafetySubject = FunctionExport<readonly [Unary, Nullary]>;
