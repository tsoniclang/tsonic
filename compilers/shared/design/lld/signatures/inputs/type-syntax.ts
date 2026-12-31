/** [lld]
 * Data and work: Translate primitive, named, grouped, union and callable syntax
 * Excludes: looking up raw names
 * Use the requested kind when translating a union. In condition position emit Either, in value
 * position form a stored union. Keep a constrained capture inside a stored pattern in its type
 * position. Flatten like connectives and remove duplicates in source order. Preserve every occurrence
 * for findings.
 * At an alias right hand side distinguish a base and one resolved where
 * application from a connective of conditions. Bind the base as an ordinary
 * type. Require a number, boolean, char or string after alias expansion.
 * In that check alone bind each standalone _ input as the same unnamed
 * base parameter. Require at least one. A constructor hole in an ordinary
 * type application keeps its established meaning.
 * In a base condition require one scalar or a choice of scalar types
 * after expanding aliases. Reject a refined member, nonscalar or empty
 * set. Canonicalize the primitive ids as a BaseSet. Preserve the condition
 * kind through a transparent alias. A field cannot hold that condition.
 */

import { design } from "../../design.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type TypeId, type PassingMode, type Input, ParameterList, type TypeList } from "../../types/rows/type-rows.js";
import { LoanPositions } from "./origins.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { CoreDeclaration } from "../../names/declarations/core.js";
import type { StaticInput } from "../../names/declarations/symbol.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import type { FunctionModifier } from "../../syntax/tokens/modifier.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Types } from "../../types/formation/formation.js";
import { ValueRequirements } from "../../types/relations/requirements.js";

// [lld] A binary slot is static. For a named requirement only the literal
// [lld] this: void marker drops the receiver. Both preserve the implementing self.
export function staticRequirement(bindings: Bindings, definition: NodeId): boolean {
    design();
}

export class Annotations {
    loans: LoanPositions;

    // [lld] A static requirement is callable through a bound but prevents
    // [lld] representing the interface as a dynamically dispatched value.
    declareStatic(this: mut<Annotations>, id: DeclarationId): void {
        design();
    }

    requiresStatic(id: DeclarationId): boolean {
        design();
    }

    declareInterface(this: mut<Annotations>, id: DeclarationId, template: TypeId): void {
        design();
    }

    interfaceType(id: DeclarationId): TypeId | null {
        design();
    }

    constructor(nodes: uint32) {
        design();
    }

    extend(this: mut<Annotations>, nodes: uint32): void {
        design();
    }

    assign(this: mut<Annotations>, node: NodeId, type: TypeId): void {
        design();
    }

    /** [lld] Replace the exact open annotation just reduced in its lexical scope. */
    refine(this: mut<Annotations>, node: NodeId, prior: TypeId, reduced: TypeId): void {
        design();
    }

    inputDomain(types: mut<Types>, input: StaticInput): TypeId | null {
        design();
    }

    forget(this: mut<Annotations>, start: uint32, end: uint32): void {
        design();
    }

    authorize(this: mut<Annotations>, bindings: Bindings, parameter: NodeId): void {
        design();
    }

    permits(application: NodeId, target: CoreDeclaration): boolean {
        design();
    }

    access(syntax: Syntax, parameter: NodeId): PassingMode {
        design();
    }

    // [lld] A method and a dynamic requirement have the receiver of the written signature.
    receiver(bindings: Bindings, definition: NodeId): PassingMode | null {
        design();
    }

    receiverAccess(syntax: Syntax, definition: NodeId): PassingMode {
        design();
    }

    get(node: NodeId): TypeId | null {
        design();
    }
}

export class CallableSite implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly owner: DeclarationId | null;

    constructor(node: NodeId, owner: DeclarationId | null) {
        design();
    }
}

/** [lld] Require a rest input that ordinary argument collection can supply. */
export function checkRest(syntax: Syntax, definition: NodeId, types: Types, input: Input, reports: mut<Reports>): void {
    design();
}

export function parameterList(bindings: Bindings, node: NodeId, annotations: Annotations): ParameterList | null {
    design();
}

export function callable(
    bindings: Bindings,
    site: CallableSite,
    types: mut<Types>,
    annotations: Annotations,
    reports: mut<Reports>,
): TypeId | null {
    design();
}

export function gives(types: Types, type: TypeId, modifier: FunctionModifier): boolean {
    design();
}

export function wantedResult(modifier: FunctionModifier): string {
    design();
}

export class TypeReader {
    constructor(
        bindings: Bindings,
        annotations: mut<Annotations>,
        items: mut<TypeList>,
        requirements: mut<ValueRequirements>,
    ) {
        design();
    }

    resolve(this: mut<TypeReader>, node: NodeId, types: mut<Types>, reports: mut<Reports>): TypeId | null {
        design();
    }
}
