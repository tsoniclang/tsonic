import {
    RoutineRole,
    ContractRole,
    ParameterRole,
    ModuleAction,
    LinkRole,
    routineRequirement,
} from "../tokens/declaration-roles.js";
import { Error, type ImplicitlyCopyable, is, type uint32 } from "../../platform/core.js";
import type { Child, Siblings } from "./children.js";
import type { FunctionModifier } from "../tokens/modifier.js";

export class Parameters implements ImplicitlyCopyable {
    readonly typeParameters: Child | null;
    readonly receiver: Child | null;
    readonly inputs: Siblings;

    constructor(typeParameters: Child | null, receiver: Child | null, inputs: Siblings) {
        this.typeParameters = typeParameters;
        this.receiver = receiver;
        this.inputs = inputs;
    }
}

export class RoutineModifiers implements ImplicitlyCopyable {
    readonly role: RoutineRole;
    readonly decorator: Child | null;
    readonly restricted: boolean;
    readonly suspension: FunctionModifier | null;
    readonly exported: boolean;

    constructor(
        role: RoutineRole,
        decorator: Child | null,
        restricted: boolean,
        suspension: FunctionModifier | null,
        exported: boolean,
    ) {
        this.role = role;
        this.decorator = decorator;
        this.restricted = restricted;
        this.suspension = suspension;
        this.exported = exported;
    }
}

export class Routine implements ImplicitlyCopyable {
    readonly name: Child;
    readonly parameters: Parameters;
    // Null if the body decides.
    readonly result: Child | null;
    readonly body: Child | null;
    readonly modifiers: RoutineModifiers;

    constructor(
        name: Child,
        parameters: Parameters,
        result: Child | null,
        body: Child | null,
        modifiers: RoutineModifiers,
    ) {
        this.name = name;
        this.parameters = parameters;
        this.result = result;
        this.body = body;
        this.modifiers = modifiers;
    }

    written(): Child {
        if (this.result === null) {
            throw new Error("The result is not known yet");
        }
        return this.result;
    }
}

export class ContractHeader implements ImplicitlyCopyable {
    readonly decorator: Child | null;
    readonly name: Child;
    readonly parameters: Child | null;
    readonly implementations: Child | null;

    constructor(decorator: Child | null, name: Child, parameters: Child | null, implementations: Child | null) {
        this.decorator = decorator;
        this.name = name;
        this.parameters = parameters;
        this.implementations = implementations;
    }
}

export class Contract implements ImplicitlyCopyable {
    readonly role: ContractRole;
    readonly header: ContractHeader;
    readonly members: Siblings;
    readonly exported: boolean;

    // A displaced private field depends on an import outside the public contract.
    readonly hiddenStorage: boolean;

    constructor(
        role: ContractRole,
        header: ContractHeader,
        members: Siblings,
        exported: boolean,
        hiddenStorage: boolean,
    ) {
        this.hiddenStorage = hiddenStorage;
        this.role = role;
        this.header = header;
        this.members = members;
        this.exported = exported;
    }
}

export class TypeAlias implements ImplicitlyCopyable {
    readonly name: Child;
    readonly parameters: Child | null;
    readonly target: Child;
    readonly exported: boolean;

    constructor(name: Child, parameters: Child | null, target: Child, exported: boolean) {
        this.name = name;
        this.parameters = parameters;
        this.target = target;
        this.exported = exported;
    }
}

// Also `static readonly` in a class.
export class ModuleConstant implements ImplicitlyCopyable {
    readonly name: Child;
    readonly annotation: Child | null;
    readonly value: Child;
    readonly exported: boolean;
    readonly restricted: boolean;

    constructor(name: Child, annotation: Child | null, value: Child, exported: boolean, restricted: boolean) {
        this.name = name;
        this.annotation = annotation;
        this.value = value;
        this.exported = exported;
        this.restricted = restricted;
    }
}

// The arrow of a text of `code`. It is a definition without a name. `names` has the type parameters that the text writes, and
// behind these `own` ones those of the function around.
export class ComputedFunction implements ImplicitlyCopyable {
    readonly names: Child | null;
    readonly own: uint32;
    readonly parameters: Siblings;
    readonly annotation: Child | null;
    // An expression or a block.
    readonly body: Child;

    constructor(names: Child | null, own: uint32, parameters: Siblings, annotation: Child | null, body: Child) {
        this.names = names;
        this.own = own;
        this.parameters = parameters;
        this.annotation = annotation;
        this.body = body;
    }
}

export class Constructor implements ImplicitlyCopyable {
    readonly name: Child;
    readonly parameters: Siblings;
    readonly body: Child | null;
    readonly restricted: boolean;

    constructor(name: Child, parameters: Siblings, body: Child | null, restricted: boolean) {
        this.restricted = restricted;
        this.name = name;
        this.parameters = parameters;
        this.body = body;
    }
}

export class Field implements ImplicitlyCopyable {
    readonly name: Child;
    readonly annotation: Child;
    readonly restricted: boolean;
    readonly frozen: boolean;

    constructor(name: Child, annotation: Child, restricted: boolean, frozen: boolean) {
        this.name = name;
        this.annotation = annotation;
        this.restricted = restricted;
        this.frozen = frozen;
    }
}

export class Parameter implements ImplicitlyCopyable {
    readonly role: ParameterRole;
    // A name, or the parts of a value.
    readonly name: Child;
    readonly annotation: Child | null;

    constructor(role: ParameterRole, name: Child, annotation: Child | null) {
        this.role = role;
        this.name = name;
        this.annotation = annotation;
    }
}

export class ModuleList implements ImplicitlyCopyable {
    readonly role: ModuleAction;
    readonly links: Siblings;
    readonly path: Child | null;
    // `export * from`. There are no links.
    readonly whole: boolean;

    constructor(role: ModuleAction, links: Siblings, path: Child | null, whole: boolean) {
        this.role = role;
        this.links = links;
        this.path = path;
        this.whole = whole;
    }
}

export class Link implements ImplicitlyCopyable {
    readonly role: LinkRole;
    readonly name: Child;
    readonly alias: Child | null;

    constructor(role: LinkRole, name: Child, alias: Child | null) {
        this.role = role;
        this.name = name;
        this.alias = alias;
    }
}

export class OperatorKey implements ImplicitlyCopyable {
    readonly base: Child;
    readonly name: Child;

    constructor(base: Child, name: Child) {
        this.base = base;
        this.name = name;
    }
}

export class Decorator implements ImplicitlyCopyable {
    readonly name: Child;

    constructor(name: Child) {
        this.name = name;
    }
}

// It has no body, and what it does is stated.
export function externalOperation(data: Routine | Constructor): boolean {
    if (is<Constructor>(data)) {
        return data.body === null;
    }
    return data.body === null && !data.modifiers.role.same(routineRequirement);
}

export type Declaration =
    | Routine
    | Contract
    | TypeAlias
    | ModuleConstant
    | Constructor
    | Field
    | Parameter
    | ModuleList
    | Link
    | OperatorKey
    | Decorator
    | ComputedFunction;
