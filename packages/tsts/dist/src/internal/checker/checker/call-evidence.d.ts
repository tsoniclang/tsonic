import type { GoPtr } from "../../../go/compat.js";
import type { Node } from "../../ast/spine.js";
import type { Symbol } from "../../ast/symbol.js";
import type { EffectiveCallArgumentOrigin, Type } from "../types.js";
import type { Checker } from "./state.js";
import type { InterfaceCallApplication } from "./interface-call-application.js";
export interface PropertyCallCalleeEvidence {
    readonly sourceSymbol: GoPtr<Symbol>;
    readonly sourceDeclaration?: GoPtr<Node>;
    readonly selectedSymbol: GoPtr<Symbol>;
    readonly selectedDeclaration?: GoPtr<Node>;
    readonly resultType: GoPtr<Type>;
    readonly receiverType: GoPtr<Type>;
    readonly receiverSymbol?: GoPtr<Symbol>;
    readonly receiverDeclaration?: GoPtr<Node>;
    readonly namedMethodApplication?: InterfaceCallApplication;
}
export interface ElementCallCalleeEvidence {
    readonly sourceSymbol: GoPtr<Symbol>;
    readonly sourceDeclaration?: GoPtr<Node>;
    readonly selectedSymbol: GoPtr<Symbol>;
    readonly selectedDeclaration?: GoPtr<Node>;
    readonly resultType: GoPtr<Type>;
    readonly selectedElementIndex?: number;
    readonly receiverType: GoPtr<Type>;
    readonly argumentType: GoPtr<Type>;
    readonly namedMethodApplication?: InterfaceCallApplication;
}
export declare function callEvidenceWantedForCallee(callee: GoPtr<Node>): boolean;
export declare function retainIdentifierCallCalleeEvidence(checker: GoPtr<Checker>, identifier: GoPtr<Node>, sourceSymbol: GoPtr<Symbol>, selectedSymbol: GoPtr<Symbol>): void;
export declare function retainPropertyCallCalleeEvidence(checker: GoPtr<Checker>, propertyAccessExpression: GoPtr<Node>, evidence: PropertyCallCalleeEvidence): void;
export declare function retainElementCallCalleeEvidence(checker: GoPtr<Checker>, elementAccessExpression: GoPtr<Node>, evidence: ElementCallCalleeEvidence): void;
export declare function retainCallArgumentOrigins(checker: Checker, callExpression: Node, origins: readonly EffectiveCallArgumentOrigin[]): void;
//# sourceMappingURL=call-evidence.d.ts.map