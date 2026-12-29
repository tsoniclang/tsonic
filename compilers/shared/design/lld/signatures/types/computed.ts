/** [lld]
 * Owns: the header of a made function from the closed `F`, and the comparison with what the text writes
 * Must not: check the body
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { Siblings } from "../../syntax/nodes/children.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Types } from "../../types/formation/formation.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { AnnotationRole } from "./requests.js";
import type { Annotations } from "../inputs/type-syntax.js";

export class ArrowInputs implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly parameters: Siblings;
    readonly result: NodeId | null;
    readonly self: TypeId | null;
    readonly role: AnnotationRole | null;

    constructor(
        node: NodeId,
        parameters: Siblings,
        result: NodeId | null,
        self: TypeId | null,
        role: AnnotationRole | null,
    ) {
        design();
    }
}

export class ComputedHeader implements ImplicitlyCopyable {
    readonly arrow: ArrowInputs;
    readonly expected: TypeId;

    constructor(arrow: ArrowInputs, expected: TypeId) {
        design();
    }
}

function result(
    bindings: Bindings,
    header: ComputedHeader,
    types: mut<Types>,
    annotations: Annotations,
    reports: mut<Reports>,
): void {
    design();
}

export function compareComputed(
    bindings: Bindings,
    header: ComputedHeader,
    types: mut<Types>,
    annotations: mut<Annotations>,
    reports: mut<Reports>,
): boolean {
    design();
}
