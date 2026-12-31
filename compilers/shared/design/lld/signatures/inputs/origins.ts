/** [lld]
 * Data and work: Eligible source positions, which of them count, complete maps and result bindings
 *   For a checked generic body and its interface requirement mark a part
 *   supplied by a type parameter as carried, also for a read or mutable
 *   input. The signature determines
 *   this before substitution. A direct result loan is never such a part.
 *   Preserve the declared sources of call signatures and external contracts, including
 *   the interface requirements published by the external module,
 *   whose implementations can be specific to an instance.
 * Excludes: inferring an ambiguous source
 */

import { design } from "../../design.js";
import { type borrow, type mut, type uint32 } from "../../platform/core.js";
import { type TypeId, type ParameterList, type PassingMode } from "../../types/rows/type-rows.js";
import { type ResultMode, type ResultBindingId } from "../../types/rows/origins.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { type Reports } from "../../diagnostics/reports.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Types } from "../../types/formation/formation.js";

export function conventionRoot(syntax: Syntax, annotation: NodeId): NodeId {
    design();
}

export class LoanPositions {
    constructor() {
        design();
    }

    authorize(this: mut<LoanPositions>, bindings: Bindings, annotation: NodeId, result: boolean): void {
        design();
    }

    permits(syntax: Syntax, application: NodeId): boolean {
        design();
    }

    validSources(syntax: Syntax, annotation: NodeId, reports: mut<Reports>): boolean {
        design();
    }

    access(annotation: NodeId): ResultMode {
        design();
    }
}

export class CallableOrigins {
    readonly signature: NodeId;
    readonly owner: DeclarationId | null;
    readonly receiver: PassingMode | null;
    readonly parameters: borrow<ParameterList, parameters>;
    readonly result: TypeId;

    constructor(
        signature: NodeId,
        owner: DeclarationId | null,
        receiver: PassingMode | null,
        parameters: ParameterList,
        result: TypeId,
    ) {
        design();
    }

    annotation(syntax: Syntax): NodeId {
        design();
    }

    carried(bindings: Bindings, types: Types, reports: mut<Reports>): PairIndex | null {
        design();
    }
}

export function noSource(bindings: Bindings, annotation: NodeId): boolean {
    design();
}

export function resultWithoutSource(bindings: Bindings, definition: NodeId): boolean {
    design();
}

export function returnsInput(types: Types, signature: TypeId, position: uint32 | null): boolean {
    design();
}

export function resultBinding(
    bindings: Bindings,
    types: mut<Types>,
    positions: LoanPositions,
    callable: CallableOrigins,
    reports: mut<Reports>,
): ResultBindingId | null {
    design();
}

export function inferredBinding(
    bindings: Bindings,
    types: mut<Types>,
    callable: CallableOrigins,
    reports: mut<Reports>,
): ResultBindingId | null {
    design();
}
