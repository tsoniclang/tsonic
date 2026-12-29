/** [lld]
 * Data and work: Routines, fields, constructors, classes, interfaces, aliases, module constants, parameters, links and
 *   decorators
 * Excludes: inferred declarations
 */

import { design } from "../../design.js";
import { RoutineRole, ContractRole, ParameterRole, ModuleAction, LinkRole } from "../tokens/declaration-roles.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { Child, Siblings } from "./children.js";
import type { FunctionModifier } from "../tokens/modifier.js";

export class Parameters implements ImplicitlyCopyable {
    readonly typeParameters: Child | null;
    readonly receiver: Child | null;
    readonly inputs: Siblings;

    constructor(typeParameters: Child | null, receiver: Child | null, inputs: Siblings) {
        design();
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
        design();
    }
}

export class Routine implements ImplicitlyCopyable {
    readonly name: Child;
    readonly parameters: Parameters;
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
        design();
    }

    written(): Child {
        design();
    }
}

export class ContractHeader implements ImplicitlyCopyable {
    readonly decorator: Child | null;
    readonly name: Child;
    readonly parameters: Child | null;
    readonly implementations: Child | null;

    constructor(decorator: Child | null, name: Child, parameters: Child | null, implementations: Child | null) {
        design();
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
        design();
    }
}

export class TypeAlias implements ImplicitlyCopyable {
    readonly name: Child;
    readonly parameters: Child | null;
    readonly target: Child;
    readonly exported: boolean;

    constructor(name: Child, parameters: Child | null, target: Child, exported: boolean) {
        design();
    }
}

export class ModuleConstant implements ImplicitlyCopyable {
    readonly name: Child;
    readonly annotation: Child | null;
    readonly value: Child;
    readonly exported: boolean;
    readonly restricted: boolean;

    constructor(name: Child, annotation: Child | null, value: Child, exported: boolean, restricted: boolean) {
        design();
    }
}

export class ComputedFunction implements ImplicitlyCopyable {
    readonly names: Child | null;
    readonly own: uint32;
    readonly parameters: Siblings;
    readonly annotation: Child | null;
    readonly body: Child;

    constructor(names: Child | null, own: uint32, parameters: Siblings, annotation: Child | null, body: Child) {
        design();
    }
}

export class Constructor implements ImplicitlyCopyable {
    readonly name: Child;
    readonly parameters: Siblings;
    readonly body: Child | null;
    readonly restricted: boolean;

    constructor(name: Child, parameters: Siblings, body: Child | null, restricted: boolean) {
        design();
    }
}

export class Field implements ImplicitlyCopyable {
    readonly name: Child;
    readonly annotation: Child;
    readonly restricted: boolean;
    readonly frozen: boolean;

    constructor(name: Child, annotation: Child, restricted: boolean, frozen: boolean) {
        design();
    }
}

export class Parameter implements ImplicitlyCopyable {
    readonly role: ParameterRole;
    readonly name: Child;
    readonly annotation: Child | null;

    constructor(role: ParameterRole, name: Child, annotation: Child | null) {
        design();
    }
}

export class ModuleList implements ImplicitlyCopyable {
    readonly role: ModuleAction;
    readonly links: Siblings;
    readonly path: Child | null;
    readonly whole: boolean;

    constructor(role: ModuleAction, links: Siblings, path: Child | null, whole: boolean) {
        design();
    }
}

export class Link implements ImplicitlyCopyable {
    readonly role: LinkRole;
    readonly name: Child;
    readonly alias: Child | null;

    constructor(role: LinkRole, name: Child, alias: Child | null) {
        design();
    }
}

export class OperatorKey implements ImplicitlyCopyable {
    readonly base: Child;
    readonly name: Child;

    constructor(base: Child, name: Child) {
        design();
    }
}

export class Decorator implements ImplicitlyCopyable {
    readonly name: Child;

    constructor(name: Child) {
        design();
    }
}

export function externalOperation(data: Routine | Constructor): boolean {
    design();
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
