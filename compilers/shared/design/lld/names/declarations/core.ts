/** [lld]
 * Data and work: Index the names of the language by spelling with their home module, type and value roles
 * Excludes: inferring a standard operation from a user name
 * Register condition in lang:comptime. Remove the five numeric operator entries
 * as privileged bounds. Keep WrappingOperator and the canonical operator keys.
 * Register where in lang:comptime as a type-syntax marker. Resolve its
 * identity through the catalog, including re-exports and import aliases.
 * It has no callable value. Keep ordinary identifiers with this spelling.
 * Register base once in lang:comptime, with a type role for the
 * condition and a value role for the single-argument read. Resolve both
 * through the ordinary binding, including aliases and re-exports.
 */

import type { NodeId } from "../../syntax/nodes/node.js";
import type { NumericOperator } from "../../syntax/tokens/operators.js";
import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import { type owned, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import {
    Primitive,
    NumericDomain,
    Library,
    ThreadCapability,
    TransferCapability,
    PlainCapability,
} from "./standard.js";

class Operation implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }
    same(other: Operation): boolean {
        design();
    }
}
class CoreMarker implements ImplicitlyCopyable {
    readonly name: string;
    readonly index: uint32;

    constructor(name: string, index: uint32) {
        this.name = name;
        this.index = index;
    }

    same(other: CoreMarker): boolean {
        design();
    }
}

export type { CoreMarker };
export const attrInline = new CoreMarker("inline", 0);
export const attrAlign = new CoreMarker("align", 1);
export const attrCname = new CoreMarker("cname", 2);
export const attrDeprecated = new CoreMarker("deprecated", 3);
export const attrNative = new CoreMarker("native", 4);
export const attrPacked = new CoreMarker("packed", 5);

class Qualifier implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }
    same(other: Qualifier): boolean {
        design();
    }
}

class Decoration implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }
    same(other: Decoration): boolean {
        design();
    }
}

/** [lld]
 * Each public modular declaration names the arithmetic instruction it selects.
 * Register wrappingAdd, wrappingSubtract, wrappingMultiply, wrappingNegate and wrappingPower
 * in lang:arithmetic with Add, Subtract, Multiply, Negate and Power respectively. These are
 * values in the catalog, distinct from operator bounds and from carrier primitives.
 */
export class WrappingOperator implements ImplicitlyCopyable {
    readonly name: string;
    readonly operator: NumericOperator;

    constructor(name: string, operator: NumericOperator) {
        design();
    }
}

type Meaning =
    | WrappingOperator
    | Primitive
    | NumericDomain
    | Library
    | TransferCapability
    | PlainCapability
    | ThreadCapability
    | Operation
    | Qualifier
    | Decoration
    | CoreMarker;
export type CoreId = Id<CoreDeclaration>;

export class CoreDeclaration implements ImplicitlyCopyable {
    readonly id: CoreId;
    readonly name: string;
    readonly meaning: Meaning;
    readonly home: string;

    constructor(id: CoreId, name: owned<string>, meaning: Meaning, home: owned<string>) {
        design();
    }

    isCharacter(): boolean {
        design();
    }
    isScalar(): boolean {
        design();
    }
    isLibrary(): boolean {
        design();
    }
    isPlain(): boolean {
        design();
    }
    isCapability(): boolean {
        design();
    }

    arity(): uint32 {
        design();
    }

    denotes(library: Library): boolean {
        design();
    }

    transferRequirement(): TransferCapability | null {
        design();
    }

    threadRequirement(): ThreadCapability | null {
        design();
    }

    isDirective(): boolean {
        design();
    }

    marker(): CoreMarker | null {
        design();
    }

    isComptimeOperation(): boolean {
        design();
    }
    isCodeOperation(): boolean {
        design();
    }
    /** [lld] Read only the bound declaration, including an alias or re-export of it. */
    wrapping(): WrappingOperator | null {
        design();
    }

    isTextRead(): boolean {
        design();
    }
    isBooleanRead(): boolean {
        design();
    }
    isBase(): boolean {
        design();
    }
    isWhere(): boolean {
        design();
    }
    isCondition(): boolean {
        design();
    }

    isOperatorTable(): boolean {
        design();
    }
    isPatternOperation(): boolean {
        design();
    }
    isShapeOperation(): boolean {
        design();
    }
    isUnsafeOperation(): boolean {
        design();
    }
    isMoveOperation(): boolean {
        design();
    }
    isCloneOperation(): boolean {
        design();
    }
    isReplaceOperation(): boolean {
        design();
    }

    primitive(): Primitive | null {
        design();
    }

    isMutableAccess(): boolean {
        design();
    }
    isOriginContract(): boolean {
        design();
    }
    isBorrowAccess(): boolean {
        design();
    }
    isOwnedAccess(): boolean {
        design();
    }
    isQuotedAccess(): boolean {
        design();
    }
    isConstructorBound(): boolean {
        design();
    }
    isUnsafeClaim(): boolean {
        design();
    }
    isTypeIdentity(): boolean {
        design();
    }
    isNonNull(): boolean {
        design();
    }
    isMustNotSuspend(): boolean {
        design();
    }
    isThreadBound(): boolean {
        design();
    }
    isOnce(): boolean {
        design();
    }

    isReferenceDecorator(): boolean {
        design();
    }
    isDropDecorator(): boolean {
        design();
    }
    isFinishDecorator(): boolean {
        design();
    }
}

export function typeRole(binding: CoreDeclaration | null): CoreDeclaration | null {
    design();
}

export function valueRole(binding: CoreDeclaration | null): CoreDeclaration | null {
    design();
}

export class CoreCatalog {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }

    at(position: uint32): CoreDeclaration {
        design();
    }

    lookup(name: string): CoreDeclaration | null {
        design();
    }
}
