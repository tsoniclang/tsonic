import type { ResolvedSourceCallInfo, ResolvedSourceElementAccessInfo, ResolvedSourceObjectLiteralElementInfo, ResolvedSourcePropertyAccessInfo, TypeCheckerQueries } from "./type-checker.js";
import type { TypePropertyInfo, TypeShapeQueries } from "./type-shape.js";
import type { RetainedTypeAliasApplication } from "./type-applications.js";
import type { Type } from "../internal/checker/types.js";
import type { GoPtr } from "../go/compat.js";
import type { Node, SourceFile } from "../internal/ast/ast.js";
import type { Program } from "../internal/compiler/program.js";
export declare function requireApplicableCallInfo(evidence: ResolvedSourceCallInfo | undefined): Extract<ResolvedSourceCallInfo, {
    readonly kind: "applicable";
}>;
export declare function propertyRows(shape: TypeShapeQueries, type: GoPtr<Type>): readonly TypePropertyInfo[];
export declare function aliasApplication(shape: TypeShapeQueries, type: GoPtr<Type>): RetainedTypeAliasApplication | undefined;
export declare function propertyAccess(checker: TypeCheckerQueries, node: GoPtr<Node>): GoPtr<ResolvedSourcePropertyAccessInfo>;
export declare function objectElement(checker: TypeCheckerQueries, node: GoPtr<Node>): GoPtr<ResolvedSourceObjectLiteralElementInfo>;
export declare function elementAccess(checker: TypeCheckerQueries, node: GoPtr<Node>): GoPtr<ResolvedSourceElementAccessInfo>;
export declare function createProgram(sourceText: string, settings?: {
    readonly noLib?: boolean;
    readonly fileName?: "index.ts" | "index.js";
    readonly checkJs?: boolean;
    readonly target?: "esnext";
}): {
    readonly program: GoPtr<Program>;
    readonly index: GoPtr<SourceFile>;
};
export declare function assertCleanSemanticDiagnostics(program: GoPtr<Program>, sourceFile: GoPtr<SourceFile>): void;
export declare function findIdentifierByText(root: GoPtr<Node>, text: string, predicate: (node: GoPtr<Node>) => boolean): GoPtr<Node>;
export declare function findFirstNodeByKind(root: GoPtr<Node>, kind: number): GoPtr<Node>;
export declare function findNodesByKind(root: GoPtr<Node>, kind: number): readonly Node[];
export declare function findPropertyAccessByName(root: GoPtr<Node>, name: string, predicate: (node: GoPtr<Node>) => boolean): GoPtr<Node>;
//# sourceMappingURL=type-checker-test-support.d.ts.map