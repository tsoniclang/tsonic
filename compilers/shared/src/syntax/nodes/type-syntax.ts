import { SequenceRole } from "../tokens/declaration-roles.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { Child, Siblings } from "./children.js";

export class TypeApplication implements ImplicitlyCopyable {
    readonly head: Child;
    readonly inputs: Siblings;

    constructor(head: Child, inputs: Siblings) {
        this.head = head;
        this.inputs = inputs;
    }
}

// `T[2][3]`. The first extent is the outermost one.
export class ArrayType implements ImplicitlyCopyable {
    readonly element: Child;
    readonly extents: Siblings;

    readonly construction: boolean;

    constructor(element: Child, extents: Siblings, construction: boolean) {
        this.construction = construction;
        this.element = element;
        this.extents = extents;
    }
}

export class FunctionType implements ImplicitlyCopyable {
    readonly parameters: Siblings;
    readonly result: Child;

    constructor(parameters: Siblings, result: Child) {
        this.parameters = parameters;
        this.result = result;
    }
}

export class UnionType implements ImplicitlyCopyable {
    readonly members: Siblings;

    constructor(members: Siblings) {
        this.members = members;
    }
}

export class GroupedType implements ImplicitlyCopyable {
    readonly inner: Child;

    constructor(inner: Child) {
        this.inner = inner;
    }
}

export class TypeSequence implements ImplicitlyCopyable {
    readonly role: SequenceRole;
    readonly elements: Siblings;

    constructor(role: SequenceRole, elements: Siblings) {
        this.role = role;
        this.elements = elements;
    }
}

export class Entry implements ImplicitlyCopyable {
    readonly label: Child | null;
    readonly domain: Child;

    constructor(label: Child | null, domain: Child) {
        this.label = label;
        this.domain = domain;
    }
}

export class ConditionalType implements ImplicitlyCopyable {
    readonly subject: Child;
    readonly condition: Child;
    readonly yes: Child;
    readonly no: Child;

    constructor(subject: Child, condition: Child, yes: Child, no: Child) {
        this.subject = subject;
        this.condition = condition;
        this.yes = yes;
        this.no = no;
    }
}

export class Inferred implements ImplicitlyCopyable {
    readonly name: Child;
    readonly restriction: Child | null;

    constructor(name: Child, restriction: Child | null) {
        this.name = name;
        this.restriction = restriction;
    }
}

export class IntersectionType implements ImplicitlyCopyable {
    readonly members: Siblings;

    constructor(members: Siblings) {
        this.members = members;
    }
}

export class TypeParameter implements ImplicitlyCopyable {
    readonly name: Child;
    readonly bounds: Siblings;
    readonly defaultType: Child | null;

    readonly output: boolean;

    constructor(name: Child, bounds: Siblings, defaultType: Child | null, output: boolean) {
        this.name = name;
        this.bounds = bounds;
        this.defaultType = defaultType;
        this.output = output;
    }
}

export class NegativeArgument implements ImplicitlyCopyable {
    readonly magnitude: Child;

    constructor(magnitude: Child) {
        this.magnitude = magnitude;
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
