import { type Node } from "../internal/ast/ast.js";
import type { Checker } from "../internal/checker/checker/state.js";
import { type Signature, type Type } from "../internal/checker/types.js";
export interface CompletedTupleFormal {
    readonly original: Signature;
    readonly declaration: Node;
    readonly binder: Type;
    readonly selected: Type;
}
export interface CompletedRestTupleUnion {
    readonly original: Signature;
    readonly declaration: Node;
    readonly selected: Type;
    readonly arms: readonly CompletedRestTupleArm[];
}
interface CompletedRestTupleArm {
    readonly annotation: Node;
    readonly original: Type;
    readonly selected: Type;
}
export declare function readCompletedTupleFormal(checker: Checker, signature: Signature, ordinal: number, selected: Type): CompletedTupleFormal | undefined;
export declare function readCompletedRestTupleUnion(checker: Checker, signature: Signature, ordinal: number, selected: Type): CompletedRestTupleUnion | undefined;
export {};
//# sourceMappingURL=signature-formal-evidence.d.ts.map