/** [lld]
 * The enclosing static parameter determines the requested domain even for a computed expression.
 * Data and work: Bind type parameters, static inputs, origin names and wildcard sites
 * Record a type application in an argument alongside its formal for delayed classification.
 * Reuse staticInput once the formal is resolved. An explicit extent needs no formal.
 * Excludes: evaluating an extent
 */

import { design } from "../../design.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Table } from "../../base/identity/table.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Siblings } from "../../syntax/nodes/children.js";
import type { NameId, Node, NodeId, NodeList } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type DeclarationId } from "../declarations/declaration.js";
import { DeclaredType, StaticInput, TypeBinder, type InputSource, type TypeTarget } from "../declarations/symbol.js";

export function typeNames(syntax: Syntax, node: NodeId): NodeId | null {
    design();
}

export function typeParameters(syntax: Syntax, node: NodeId): NodeId | null {
    design();
}

export function typeParameterCount(syntax: Syntax, node: NodeId): uint32 {
    design();
}

export function parameters(syntax: Syntax, node: NodeId): Siblings | null {
    design();
}

export function moduleReceiver(syntax: Syntax, definition: NodeId): boolean {
    design();
}

export function takesRest(syntax: Syntax, node: NodeId): boolean {
    design();
}

/** [lld] Skip intersections and grouping to identify one semantic atom. Keep
 * the grouping written around that atom for the related diagnostic site.
 * Resume at the end of the atom. A disjunction is one atom.
 */
export class Conjunct implements ImplicitlyCopyable {
    readonly atom: NodeId;
    readonly written: NodeId;

    constructor(syntax: Syntax, start: uint32) {
        design();
    }
}

export function headOf(syntax: Syntax, bound: NodeId): NodeId {
    design();
}

export class Inputs {
    types: Table<Node, TypeTarget | null>;
    parameters: PairIndex;
    origins: PairIndex;
    required: NodeList;

    constructor() {
        design();
    }

    surround(this: mut<Inputs>, syntax: Syntax, list: NodeId, own: uint32, binders: NodeList): void {
        design();
    }

    declare(this: mut<Inputs>, syntax: Syntax, owner: DeclarationId, list: NodeId, reports: mut<Reports>): boolean {
        design();
    }

    variable(syntax: Syntax, owner: DeclarationId, name: NameId): TypeBinder | null {
        design();
    }

    staticBound(syntax: Syntax, binder: NodeId): NodeId | null {
        design();
    }

    staticParameter(syntax: Syntax, owner: DeclarationId, name: NameId): DeclaredType | null {
        design();
    }

    hidesConstant(syntax: Syntax, owner: DeclarationId, name: NameId): boolean {
        design();
    }

    ownStatic(syntax: Syntax, owner: DeclarationId, name: NameId): NodeId | null {
        design();
    }

    valueParameter(syntax: Syntax, owner: DeclarationId, name: NameId): NodeId | null {
        design();
    }

    markWildcard(this: mut<Inputs>, site: NodeId, call: NodeId): void {
        design();
    }

    // Preserve holes for signature formation separately from pattern wildcards.
    markHole(this: mut<Inputs>, site: NodeId): void {
        design();
    }

    hole(site: NodeId): boolean {
        design();
    }

    wildcard(site: NodeId): NodeId | null {
        design();
    }

    application(this: mut<Inputs>, site: NodeId, binder: NodeId): void {
        design();
    }

    add(this: mut<Inputs>, site: NodeId, source: InputSource, binder: NodeId | null): void {
        design();
    }

    require(this: mut<Inputs>, local: NodeId, from: NodeId): void {
        design();
    }

    expression(this: mut<Inputs>, syntax: Syntax, site: NodeId): void {
        design();
    }

    before(end: uint32): uint32 | null {
        design();
    }
    computed(site: NodeId): boolean {
        design();
    }

    /** [lld] Record the role of an explicit input independently of the array extent role. */
    markCheckInput(this: mut<Inputs>, site: NodeId): void {
        design();
    }

    checkInput(site: NodeId): boolean {
        design();
    }

    markExtent(this: mut<Inputs>, site: NodeId): void {
        design();
    }
    extent(site: NodeId): boolean {
        design();
    }
    pending(site: NodeId): boolean {
        design();
    }

    caller(site: NodeId): NodeId | null {
        design();
    }

    hasCandidates(): boolean {
        design();
    }

    staticInput(syntax: Syntax, site: NodeId): StaticInput | null {
        design();
    }

    source(syntax: Syntax, site: NodeId): InputSource | null {
        design();
    }
}
