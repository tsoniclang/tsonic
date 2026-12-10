import type { GoPtr } from "../go/compat.js";
import type { Checker } from "../internal/checker/checker/state.js";
import type { Node } from "../internal/ast/ast.js";
import type { IndexFlags, Type } from "../internal/checker/types.js";
export interface TypeKeyOfComponents {
    readonly target: Type;
    readonly indexFlags: IndexFlags;
}
export type TypeSubstitutionComponents = {
    readonly kind: "no-infer";
    readonly base: Type;
} | {
    readonly kind: "constrained";
    readonly base: Type;
    readonly constraint: Type;
};
export interface TypeTemplateLiteralComponents {
    readonly texts: readonly string[];
    readonly types: readonly GoPtr<Type>[];
}
export declare function readTypeKeyOfComponents(checker: GoPtr<Checker>, type: GoPtr<Type>): TypeKeyOfComponents | undefined;
export declare function readTypeSubstitutionComponents(checker: GoPtr<Checker>, type: GoPtr<Type>): TypeSubstitutionComponents | undefined;
export declare function isNoInferApplication(checker: Checker, annotation: Node, selected: Type): boolean;
export declare function readTypeTemplateLiteralComponents(checker: GoPtr<Checker>, type: GoPtr<Type>): TypeTemplateLiteralComponents | undefined;
//# sourceMappingURL=type-dependent-operands.d.ts.map