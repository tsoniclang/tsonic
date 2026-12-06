import type { GoPtr } from "../go/compat.js";
import type { SourceFile } from "../internal/ast/ast.js";
import type { Node } from "../internal/ast/spine.js";
import type { Symbol } from "../internal/ast/symbol.js";
import type { Checker } from "../internal/checker/checker/state.js";
import type { ExtensionForAwaitOfIterationMechanism, ExtensionForOfIterationMechanism } from "../internal/checker/checker/iteration-evidence.js";
import type { Signature, Type } from "../internal/checker/types.js";
export declare function completedSourceCallableEnd(checker: Checker, file: SourceFile, declaration: Node, body: GoPtr<Node>): boolean | undefined;
interface GeneratorChannelBinding {
    readonly declaration: Node;
    readonly resultParameter: GoPtr<Node>;
    readonly parameterType: Type;
    readonly argumentType: Type;
}
export interface ResolvedSourceAsyncFunctionInfo {
    readonly declaration: Node;
    readonly signature: Signature;
    readonly handle: Type;
    readonly parameter: Type;
    readonly argument: Type;
    readonly completion: Type;
}
export declare function resolveSourceAsyncFunctionInfo(checker: Checker, sourceFile: SourceFile, declaration: Node): GoPtr<ResolvedSourceAsyncFunctionInfo>;
interface SourceAwaitOccurrence {
    readonly occurrence: Node;
    readonly expression: Node;
    readonly operandType: Type;
    readonly completion: Type;
}
export type ResolvedSourceAwaitInfo = (SourceAwaitOccurrence & {
    readonly kind: "immediate";
}) | (SourceAwaitOccurrence & {
    readonly kind: "native-promise";
    readonly target: Type;
    readonly parameter: Type;
    readonly argument: Type;
}) | (SourceAwaitOccurrence & {
    readonly kind: "thenable";
    readonly member: Symbol;
    readonly method: Signature;
    readonly callbackType: Type;
    readonly callback: Signature;
    readonly argument: Type;
});
export declare function resolveSourceAwaitInfo(checker: Checker, sourceFile: SourceFile, occurrence: Node): GoPtr<ResolvedSourceAwaitInfo>;
export interface ResolvedSourceGeneratorInfo {
    readonly declaration: Node;
    readonly signature: Signature;
    readonly resultDeclaration: GoPtr<Node>;
    readonly generatorKind: "sync" | "async";
    readonly sourceReturnType: Type;
    readonly iterationTypes: ResolvedSourceIterationTypes;
    readonly yieldTypeBinding: GoPtr<GeneratorChannelBinding>;
    readonly returnTypeBinding: GoPtr<GeneratorChannelBinding>;
    readonly nextTypeBinding: GoPtr<GeneratorChannelBinding>;
}
export interface ResolvedSourceIterationTypes {
    readonly yieldType: Type;
    readonly returnType: Type;
    readonly nextType: Type;
}
export interface ResolvedSourceYieldInfo {
    readonly yieldExpression: Node;
    readonly generator: ResolvedSourceGeneratorInfo;
    readonly yieldKind: "value" | "delegate";
    readonly operand?: {
        readonly expression: Node;
        readonly type: Type;
    };
    readonly sourceYieldType: Type;
    readonly sourceResumeType: Type;
    readonly delegation?: {
        readonly kind: ExtensionForOfIterationMechanism["kind"] | ExtensionForAwaitOfIterationMechanism["kind"];
        readonly sourceIterableType: Type;
        readonly iterationTypes: ResolvedSourceIterationTypes;
        readonly mechanism: ExtensionForOfIterationMechanism | ExtensionForAwaitOfIterationMechanism;
    };
}
export type ResolvedWellKnownSymbolKind = "has-instance" | "is-concat-spreadable" | "iterator" | "async-iterator" | "match" | "match-all" | "replace" | "search" | "species" | "split" | "to-primitive" | "to-string-tag" | "unscopables" | "dispose" | "async-dispose";
export interface ResolvedSourceWellKnownSymbolInfo {
    readonly kind: ResolvedWellKnownSymbolKind;
    readonly expression: Node;
    readonly sourceSymbol?: Symbol;
    readonly directGlobalReference: boolean;
    readonly sourceDeclaration?: Node;
    readonly wellKnownSymbol: Symbol;
    readonly wellKnownDeclaration?: Node;
    readonly type: Type;
}
export interface ResolvedSourceDisposalAlternative {
    readonly sourceType: Type;
    readonly kind: "sync" | "async";
    readonly selectedSymbol: Symbol;
    readonly selectedDeclaration?: Node;
    readonly selectedType: Type;
}
export interface ResolvedSourceResourceManagementInfo {
    readonly declaration: Node;
    readonly declarationKind: "using" | "await using";
    readonly acquisition: {
        readonly kind: "initializer";
        readonly expression: Node;
        readonly sourceType: Type;
    } | {
        readonly kind: "iteration";
        readonly statement: Node;
        readonly sourceType: Type;
    };
    readonly sourceResourceType: Type;
    readonly acceptsNullish: true;
    readonly disposal: {
        readonly kind: "selected";
        readonly alternatives: readonly ResolvedSourceDisposalAlternative[];
    } | {
        readonly kind: "untyped-dynamic";
        readonly sourceType: Type;
    };
}
export declare function resolveSourceGeneratorInfo(checker: Checker, sourceFile: SourceFile, declaration: Node): GoPtr<ResolvedSourceGeneratorInfo>;
export declare function resolveSourceYieldInfo(checker: Checker, sourceFile: SourceFile, yieldExpression: Node, generatorOf: (declaration: Node) => GoPtr<ResolvedSourceGeneratorInfo>): GoPtr<ResolvedSourceYieldInfo>;
export declare function resolveSourceWellKnownSymbolInfo(checker: GoPtr<Checker>, node: GoPtr<Node>): GoPtr<ResolvedSourceWellKnownSymbolInfo>;
export declare function resolveSourceResourceManagementInfo(checker: GoPtr<Checker>, declaration: GoPtr<Node>): GoPtr<ResolvedSourceResourceManagementInfo>;
export {};
//# sourceMappingURL=source-control-flow-evidence.d.ts.map