/** [lld]
 * Data and work: Application, array, signature, union, group, sequence, binder and negative argument
 * Excludes: normalization
 * Keep entry labels, output positions, grouped alternatives and conditional edges in source order. A hole remains a name until the expected kind is known.
 * Use one intersection for both syntax forms. Only the requested kind decides whether A & B
 * qualifies a stored interface or conjoins conditions. Each entry has its own node.
 */

import { design } from "../../design.js";
import { SequenceRole } from "../tokens/declaration-roles.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { Child, Siblings } from "./children.js";

export class TypeApplication implements ImplicitlyCopyable {
    readonly head: Child;
    readonly inputs: Siblings;

    constructor(head: Child, inputs: Siblings) {
        design();
    }
}

export class ArrayType implements ImplicitlyCopyable {
    readonly element: Child;
    readonly extents: Siblings;

    readonly construction: boolean;

    constructor(element: Child, extents: Siblings, construction: boolean) {
        design();
    }
}

export class FunctionType implements ImplicitlyCopyable {
    readonly parameters: Siblings;
    readonly result: Child;

    constructor(parameters: Siblings, result: Child) {
        design();
    }
}

export class UnionType implements ImplicitlyCopyable {
    readonly members: Siblings;

    constructor(members: Siblings) {
        design();
    }
}

export class GroupedType implements ImplicitlyCopyable {
    readonly inner: Child;

    constructor(inner: Child) {
        design();
    }
}

export class TypeSequence implements ImplicitlyCopyable {
    readonly role: SequenceRole;
    readonly elements: Siblings;

    constructor(role: SequenceRole, elements: Siblings) {
        design();
    }
}

export class Entry implements ImplicitlyCopyable {
    readonly label: Child | null;
    readonly domain: Child;

    constructor(label: Child | null, domain: Child) {
        design();
    }
}

export class ConditionalType implements ImplicitlyCopyable {
    readonly subject: Child;
    readonly condition: Child;
    readonly yes: Child;
    readonly no: Child;

    constructor(subject: Child, condition: Child, yes: Child, no: Child) {
        design();
    }
}

export class Inferred implements ImplicitlyCopyable {
    readonly name: Child;
    readonly restriction: Child | null;

    constructor(name: Child, restriction: Child | null) {
        design();
    }
}

export class IntersectionType implements ImplicitlyCopyable {
    readonly members: Siblings;

    constructor(members: Siblings) {
        design();
    }
}

export class TypeParameter implements ImplicitlyCopyable {
    readonly name: Child;
    readonly bounds: Siblings;
    readonly defaultType: Child | null;

    readonly output: boolean;

    constructor(name: Child, bounds: Siblings, defaultType: Child | null, output: boolean) {
        design();
    }
}

export class NegativeArgument implements ImplicitlyCopyable {
    readonly magnitude: Child;

    constructor(magnitude: Child) {
        design();
    }
}

export type TypeSyntax =
    | TypeApplication
    | ArrayType
    | FunctionType
    | UnionType
    | GroupedType
    | TypeSequence
    | TypeParameter
    | Entry
    | ConditionalType
    | Inferred
    | IntersectionType
    | NegativeArgument;
