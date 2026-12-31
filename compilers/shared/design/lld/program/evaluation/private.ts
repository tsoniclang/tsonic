/** [lld]
 * Responsibility: The numbered roots of one private group: module constants, explicit operands and at most one
 *   question about a body
 */

import type { TypeId } from "../../types/rows/type-rows.js";
import { design } from "../../design.js";
import type { Span } from "../../source/span.js";
import type { IdList } from "../../base/identity/list.js";
import type { InstanceId } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut, type owned, type uint32, type ImplicitlyCopyable } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Bodies } from "../search/bodies.js";
import type { Demand } from "../applications/demand.js";
import type { Initializers } from "../templates/initializers.js";
import type { ProgramRows } from "../rows/program.js";
import { type Applied } from "../templates/requests.js";
import { type Source } from "../applications/translation.js";
import { type Waiting } from "../search/waiting.js";

export class Asked {
    readonly owner: DeclarationId;
    readonly node: NodeId;
    readonly source: Source;

    readonly use: Span | null;

    constructor(owner: DeclarationId, node: NodeId, source: owned<Source>, use: Span | null) {
        design();
    }
}

class GroupExtent implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    same(other: GroupExtent): boolean {
        design();
    }
}

export type { GroupExtent };

export const groupOnlyCalls = new GroupExtent("OnlyCalls");
export const groupCallsAndClaims = new GroupExtent("CallsAndClaims");

export class Reached {
    readonly constants: IdList<Declaration>;
    readonly helpers: IdList<Declaration>;
    readonly applied: boolean;
    readonly waiting: List<Waiting>;
    readonly extent: GroupExtent;

    constructor(
        constants: owned<IdList<Declaration>>,
        helpers: owned<IdList<Declaration>>,
        applied: boolean,
        waiting: owned<List<Waiting>>,
        extent: owned<GroupExtent>,
    ) {
        design();
    }
}

export function requestsIn(bindings: Bindings, headers: Headers, helpers: IdList<Declaration>): boolean {
    design();
}

/** [lld] Keep the verified body and its evaluation mode together at the request that chose both. */
export class EvaluationRoot implements ImplicitlyCopyable {
    readonly instance: InstanceId;
    readonly operand: boolean;

    constructor(instance: InstanceId, operand: boolean) {
        design();
    }
}

/** [lld]
 * Use Bodies.searchFragment and searchDefinition for trial activation,
 * and Bodies.lowerOperand for each committed operand. Both paths borrow
 * the project stamp source. Keep evaluation on the same verified operations.
 */
export class PrivateGroup {
    constructor(bindings: Bindings, inputs: Initializers, reached: Reached, asked: Asked | null) {
        design();
    }

    count(): uint32 {
        design();
    }
    end(): uint32 {
        design();
    }
    text(number: uint32): uint32 {
        design();
    }
    textCount(): uint32 {
        design();
    }
    isText(position: uint32): boolean {
        design();
    }
    refused(id: DeclarationId): boolean {
        design();
    }
    has(id: DeclarationId): boolean {
        design();
    }
    whole(position: uint32): uint32 {
        design();
    }
    single(position: uint32): boolean {
        design();
    }
    caller(site: NodeId): NodeId | null {
        design();
    }

    /** [lld] An applied calculation publishes its value under this closed term. */
    calculation(position: uint32): TypeId | null {
        design();
    }

    application(position: uint32): Applied | null {
        design();
    }

    use(position: uint32): Span | null {
        design();
    }

    at(position: uint32): DeclarationId {
        design();
    }

    site(bindings: Bindings, position: uint32): NodeId {
        design();
    }

    idle(position: uint32): boolean {
        design();
    }

    root(position: uint32): InstanceId | null {
        design();
    }

    evaluationRoot(position: uint32): EvaluationRoot {
        design();
    }

    requireRoot(position: uint32): InstanceId {
        design();
    }

    verify(
        this: mut<PrivateGroup>,
        headers: mut<Headers>,
        bodies: mut<Bodies>,
        group: mut<Demand>,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}
