import type { GoPtr } from "../../../go/compat.js";
import type { Node } from "../../ast/spine.js";
import type { Symbol } from "../../ast/symbol.js";
import type { Signature, Type } from "../types.js";
import type { Checker, IterationTypes } from "./state.js";
export declare const sourceIterationEvidenceLimits: Readonly<{
    maxUnionAlternatives: 4096;
    maxUnionDepth: 64;
}>;
export interface ExtensionSelectedIterationTypes {
    readonly yieldType: GoPtr<Type>;
    readonly returnType: GoPtr<Type>;
    readonly nextType: GoPtr<Type>;
}
interface ExtensionSelectedIterationProtocolBase {
    readonly sourceIterableType: Type;
    readonly iterationTypes: ExtensionSelectedIterationTypes;
}
export type ExtensionSelectedIterationProtocol = ExtensionSelectedIterationProtocolBase & {
    readonly resolutionKind: "known-iterable-instantiation";
    readonly iterableTargetType: Type;
    readonly iterableSymbol: GoPtr<Symbol>;
    readonly iterableValueDeclaration: GoPtr<Node>;
    readonly iterableDeclarations: readonly GoPtr<Node>[];
    readonly iteratorMethodSymbol?: never;
    readonly iteratorMethodValueDeclaration?: never;
    readonly iteratorMethodDeclarations?: never;
    readonly iteratorMethodType?: never;
    readonly iteratorType?: never;
} | ExtensionSelectedIterationProtocolBase & {
    readonly resolutionKind: "selected-iterator-member";
    readonly iteratorMethodSymbol: Symbol;
    readonly iteratorMethodValueDeclaration: GoPtr<Node>;
    readonly iteratorMethodDeclarations: readonly GoPtr<Node>[];
    readonly iteratorMethodType: Type;
    readonly iteratorType: Type;
    readonly iterableTargetType?: never;
    readonly iterableSymbol?: never;
    readonly iterableValueDeclaration?: never;
    readonly iterableDeclarations?: never;
};
export interface CheckedIteratorCall {
    readonly receiverType: Type;
    readonly declaringApplication: Type | null;
    readonly symbol: Symbol;
    readonly memberDeclaration: Node;
    readonly declaration: Node;
    readonly signature: Signature;
    readonly resultType: Type;
}
export interface CheckedIteratorRead {
    readonly symbol: Symbol;
    readonly declaration: Node;
    readonly type: Type;
}
export interface CheckedIteratorResultArm {
    readonly type: Type;
    readonly done: {
        readonly kind: "absent";
    } | {
        readonly kind: "read";
        readonly member: CheckedIteratorRead;
        readonly optional: boolean;
    };
    readonly mayComplete: boolean;
    readonly value: CheckedIteratorRead | null;
}
export type CheckedIteratorClose = {
    readonly kind: "none";
} | {
    readonly kind: "required" | "optional";
    readonly call: CheckedIteratorCall;
};
export type CheckedSynchronousIteratorExecution = {
    readonly kind: "type-only";
} | {
    readonly kind: "unavailable";
    readonly role: "acquire" | "next" | "result" | "close";
} | {
    readonly kind: "selected";
    readonly acquire: CheckedIteratorCall;
    readonly next: CheckedIteratorCall;
    readonly resultArms: readonly [CheckedIteratorResultArm, ...CheckedIteratorResultArm[]];
    readonly close: CheckedIteratorClose;
};
export type ExtensionForOfAtomicIterationMechanism = {
    readonly kind: "synchronous-iterator-protocol";
    readonly sourceIterableType: Type;
    readonly protocol: ExtensionSelectedIterationProtocol;
    readonly execution: CheckedSynchronousIteratorExecution;
} | {
    readonly kind: "array-like-index";
    readonly sourceIterableType: Type;
    readonly selectedIndexType: Type;
} | {
    readonly kind: "string-code-unit-index";
    readonly sourceIterableType: Type;
} | {
    readonly kind: "untyped-dynamic-iteration";
    readonly sourceIterableType: Type;
};
export type ExtensionForAwaitOfAtomicIterationMechanism = {
    readonly kind: "asynchronous-iterator-protocol";
    readonly sourceIterableType: Type;
    readonly protocol: ExtensionSelectedIterationProtocol;
} | {
    readonly kind: "synchronous-iterator-adapted-to-async";
    readonly sourceIterableType: Type;
    readonly protocol: ExtensionSelectedIterationProtocol;
} | {
    readonly kind: "array-like-index-adapted-to-async";
    readonly sourceIterableType: Type;
    readonly selectedIndexType: Type;
} | {
    readonly kind: "string-code-unit-index-adapted-to-async";
    readonly sourceIterableType: Type;
} | {
    readonly kind: "untyped-dynamic-iteration";
    readonly sourceIterableType: Type;
};
export type ExtensionForOfIterationMechanism = ExtensionForOfAtomicIterationMechanism | {
    readonly kind: "union";
    readonly alternatives: readonly [ExtensionForOfAtomicIterationMechanism, ...ExtensionForOfAtomicIterationMechanism[]];
};
export type ExtensionForAwaitOfIterationMechanism = ExtensionForAwaitOfAtomicIterationMechanism | {
    readonly kind: "union";
    readonly alternatives: readonly [ExtensionForAwaitOfAtomicIterationMechanism, ...ExtensionForAwaitOfAtomicIterationMechanism[]];
};
export type ExtensionCheckedIterationSelection = {
    readonly subject: {
        readonly kind: "for-in";
        readonly node: Node;
    };
    readonly iterationKind: "for-in";
    readonly sourceIterableType: Type;
    readonly sourceElementType: Type;
    readonly mechanism: {
        readonly kind: "property-key-enumeration";
    };
} | {
    readonly subject: {
        readonly kind: "for-of";
        readonly node: Node;
        readonly expression: Node;
    };
    readonly iterationKind: "for-of";
    readonly sourceIterableType: Type;
    readonly sourceElementType: Type;
    readonly mechanism: ExtensionForOfIterationMechanism;
} | {
    readonly subject: {
        readonly kind: "for-of";
        readonly node: Node;
        readonly expression: Node;
    };
    readonly iterationKind: "for-await-of";
    readonly sourceIterableType: Type;
    readonly sourceElementType: Type;
    readonly mechanism: ExtensionForAwaitOfIterationMechanism;
} | {
    readonly subject: {
        readonly kind: "spread";
        readonly node: Node;
    };
    readonly sourceIterableType: Type;
    readonly sourceElementType: Type;
    readonly iterationKind?: never;
    readonly mechanism?: never;
};
export interface ExtensionCheckedIterationResult {
    readonly elementType: Type;
    readonly selection: ExtensionCheckedIterationSelection | undefined;
}
export interface CompletedForOfSource {
    readonly expression: Node;
    readonly iterationKind: "for-of" | "for-await-of";
    readonly sourceIterableType: Type;
    readonly sourceElementType: Type;
    selection?: ExtensionCheckedIterationSelection;
}
export type PromiseResolution = {
    readonly kind: "native-promise";
    readonly argument: Type;
} | {
    readonly kind: "thenable";
    readonly argument: Type;
    readonly member: Symbol;
    readonly method: Signature;
    readonly callbackType: Type;
    readonly callback: Signature;
} | {
    readonly kind: "unselected";
    readonly argument: Type;
};
export interface CompletedAwaitSource {
    readonly expression: Node;
    readonly operandType: Type;
    readonly completion: Type;
    readonly route: "immediate" | Exclude<PromiseResolution, {
        readonly kind: "unselected";
    }>;
}
export interface CompletedYieldSource {
    readonly declaration: Node;
    readonly expression: GoPtr<Node>;
    readonly delegatedWith: Type | null;
    readonly operandType: Type;
    readonly sourceYieldType: Type;
    readonly sourceResumeType: Type;
}
export interface ExtensionCheckedYieldStarResult {
    readonly sourceIterableType: Type;
    readonly iterationTypes: ExtensionSelectedIterationTypes;
    readonly mechanism: ExtensionForOfIterationMechanism | ExtensionForAwaitOfIterationMechanism;
}
export declare function freezeExtensionCheckedIterationSelection(checker: GoPtr<Checker>, selection: ExtensionCheckedIterationSelection): ExtensionCheckedIterationSelection;
export declare function freezeExtensionCheckedYieldStarResult(checker: GoPtr<Checker>, result: ExtensionCheckedYieldStarResult, asynchronous: boolean): ExtensionCheckedYieldStarResult;
export interface ExtensionIterationSelectionBudget {
    remainingUnionAlternatives: number;
    exhausted: boolean;
}
export interface ExtensionIterationProtocolSelectionCapture {
    readonly checker: GoPtr<Checker>;
    readonly executable: boolean;
    readonly budget: ExtensionIterationSelectionBudget;
    mechanism: ExtensionForOfIterationMechanism | ExtensionForAwaitOfIterationMechanism | undefined;
}
export declare function extensionIterationTypesMatch(left: IterationTypes, right: IterationTypes): boolean;
export declare function captureKnownIterableInstantiation(capture: ExtensionIterationProtocolSelectionCapture, sourceIterableType: GoPtr<Type>, iterationTypes: IterationTypes, execution: CheckedSynchronousIteratorExecution): void;
export declare function captureSelectedIteratorMember(capture: ExtensionIterationProtocolSelectionCapture, sourceIterableType: GoPtr<Type>, iteratorMethodSymbol: GoPtr<Symbol>, iteratorMethodType: GoPtr<Type>, iteratorType: GoPtr<Type>, iterationTypes: IterationTypes, execution: CheckedSynchronousIteratorExecution): void;
export declare function setExtensionProtocolMechanismKind(capture: ExtensionIterationProtocolSelectionCapture, kind: "synchronous-iterator-protocol" | "asynchronous-iterator-protocol" | "synchronous-iterator-adapted-to-async", iterationTypes: IterationTypes): void;
export declare function isForOfIterationMechanism(mechanism: ExtensionForOfIterationMechanism | ExtensionForAwaitOfIterationMechanism, checker: GoPtr<Checker>): mechanism is ExtensionForOfIterationMechanism;
export declare function isForAwaitOfIterationMechanism(mechanism: ExtensionForOfIterationMechanism | ExtensionForAwaitOfIterationMechanism, checker: GoPtr<Checker>): mechanism is ExtensionForAwaitOfIterationMechanism;
export declare function combineExtensionProtocolMechanisms(capture: ExtensionIterationProtocolSelectionCapture, children: readonly ExtensionIterationProtocolSelectionCapture[], forAwaitOf: boolean): void;
export declare function createChildExtensionIterationCapture(capture: ExtensionIterationProtocolSelectionCapture): ExtensionIterationProtocolSelectionCapture;
export declare function captureExtensionArrayOrStringIteration(capture: ExtensionIterationProtocolSelectionCapture, forAwaitOf: boolean, arrayType: GoPtr<Type>, selectedIndexType: GoPtr<Type>, stringType: GoPtr<Type>): void;
export declare function createExtensionIterationProtocolSelectionCapture(checker: GoPtr<Checker>, executable: boolean): ExtensionIterationProtocolSelectionCapture;
export declare function createExtensionForInIterationSelection(checker: GoPtr<Checker>, statement: Node, sourceIterableType: Type, sourceElementType: Type): ExtensionCheckedIterationSelection;
export {};
//# sourceMappingURL=iteration-evidence.d.ts.map