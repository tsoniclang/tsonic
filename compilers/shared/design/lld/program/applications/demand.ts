/** [lld]
 * Use the selected actuals to reserve the checked computation body only for a private group.
 * Preserve the external id of a function value. Publish only device bodies to the writer.
 * Owns: Stable instance identities, queue and reachability, for bodies that run, for a proof or for a search
 * A symbolic delivery retains its use site if there is no concrete claim yet.
 * A closed delivery requires the actual implementation claim.
 * Excludes: Overload ranking
 * At a dynamic ScalarView introducing a refinement, reserve a made
 * instance with the closed
 * refinement as owner. Its signature reads one base value and returns
 * the named type by value. All copies of a refinement are representation
 * copies, so its owner never needs a made clone. Answer the signature
 * from the owner's actual shape. Reserve before following the predicate
 * and its dependencies. No dynamic use means no made demand.
 */

import { design } from "../../design.js";
import { Clones } from "./clones.js";
import { Range } from "../../typing/context/requests.js";
import { Answers } from "../projection/answers.js";
import { Table } from "../../base/identity/table.js";
import { IdList } from "../../base/identity/list.js";
import { type DeliveryId, DeliveryKey, type ExternalId, type InstanceId, InstanceKey } from "../../core/storage/key.js";
import type { Body } from "../../core/bodies/body.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Keys } from "../../instances/keys.js";
import { Arrows } from "../../lowering/expressions/closures.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type borrow, type origins, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { Asked } from "../../signatures/descriptions/described.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedBody, TypedRows } from "../../typing/rows/body.js";
import { Selected } from "../../typing/rows/targets.js";
import { Conversion } from "../../instances/template.js";
import { Deliveries } from "../projection/deliveries.js";
import { Externals } from "../rows/externals.js";
import { Layouts } from "../types/layouts.js";
import type { ProgramRows } from "../rows/program.js";
import { Promises } from "../loans/promises.js";

export class DemandRole implements ImplicitlyCopyable {
    private readonly rank: uint32;

    constructor(rank: uint32) {
        this.rank = rank;
    }
    same(other: DemandRole): boolean {
        design();
    }
}

export const demandCode = new DemandRole(0);
export const demandProof = new DemandRole(1);
export const demandSearch = new DemandRole(2);
export const demandGroup = new DemandRole(3);

export class Reason implements ImplicitlyCopyable {
    readonly site: Span;
    readonly place: Span;
    readonly asker: uint32 | null;

    constructor(site: Span, place: Span, asker: uint32 | null) {
        design();
    }
}

export class Followed {
    clones: Clones;
    keys: Keys;
    requests: Table<InstanceKey, Reason>;

    constructor() {
        design();
    }
}

export class Demand {
    plainJob: InstanceId | null;
    readonly bindings: borrow<Bindings, bindings>;
    layouts: origins<Layouts, bindings>;
    promises: Promises;
    externals: Externals;
    deliveries: Deliveries;
    readonly symbolic: boolean;
    readonly asks: boolean;
    readonly early: boolean;
    answers: Answers;
    followed: Followed;
    asker: uint32 | null;
    arrows: Arrows;
    conversions: List<Conversion>;

    constructor(bindings: Bindings, role: DemandRole) {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: uint32): DeclarationId {
        design();
    }
    key(position: uint32): InstanceKey {
        design();
    }
    header(position: uint32): CallableHeader {
        design();
    }
    selected(position: uint32): Selected {
        design();
    }

    close(this: mut<Demand>): uint32 {
        design();
    }

    reserveDefinition(
        this: mut<Demand>,
        headers: Headers,
        declaration: DeclarationId,
        reports: mut<Reports>,
    ): InstanceId | null {
        design();
    }

    reserve(this: mut<Demand>, key: InstanceKey, reports: mut<Reports>): InstanceId | null {
        design();
    }

    requested(position: uint32): Span {
        design();
    }

    request(this: mut<Demand>, key: InstanceKey, site: Span, reports: mut<Reports>): InstanceId | null {
        design();
    }

    requestAt(this: mut<Demand>, key: InstanceKey, site: Span, place: Span, reports: mut<Reports>): InstanceId | null {
        design();
    }

    review(this: mut<Demand>, key: InstanceKey, site: Span, reports: mut<Reports>): void {
        design();
    }

    fragment(this: mut<Demand>, id: DeclarationId, result: TypeId): InstanceId {
        design();
    }

    reserveFragment(this: mut<Demand>, key: InstanceKey, result: TypeId, site: Span): InstanceId {
        design();
    }

    copy(
        this: mut<Demand>,
        headers: Headers,
        type: TypeId,
        converting: boolean,
        node: NodeId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    supplies(
        headers: Headers,
        declaration: DeclarationId,
        header: CallableHeader,
        site: Span,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    includeError(this: mut<Demand>, headers: mut<Headers>): void {
        design();
    }

    errorType(): TypeId {
        design();
    }

    contracts(this: mut<Demand>, headers: mut<Headers>, reports: mut<Reports>): boolean {
        design();
    }

    external(
        this: mut<Demand>,
        headers: mut<Headers>,
        target: Selected,
        asked: Asked,
        reports: mut<Reports>,
    ): ExternalId | null {
        design();
    }

    quoted(this: mut<Demand>, headers: mut<Headers>, key: InstanceKey, site: Span, reports: mut<Reports>): void {
        design();
    }

    delivered(headers: Headers, id: DeliveryId): IdList<InstanceKey> {
        design();
    }

    deliver(
        this: mut<Demand>,
        headers: Headers,
        key: DeliveryKey,
        claim: NodeId,
        site: Span,
        reports: mut<Reports>,
    ): DeliveryId | null {
        design();
    }

    references(
        this: mut<Demand>,
        headers: mut<Headers>,
        rows: TypedRows,
        range: Range,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    calls(
        this: mut<Demand>,
        headers: mut<Headers>,
        declaration: DeclarationId,
        body: TypedBody,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    declares(this: mut<Demand>, headers: mut<Headers>, declaration: DeclarationId, reports: mut<Reports>): boolean {
        design();
    }

    stores(
        this: mut<Demand>,
        headers: mut<Headers>,
        declaration: DeclarationId,
        bodies: List<Body>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    expand(
        this: mut<Demand>,
        headers: mut<Headers>,
        declaration: DeclarationId,
        start: uint32,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    settle(this: mut<Demand>, headers: mut<Headers>, start: uint32, other: Span, reports: mut<Reports>): boolean {
        design();
    }

    publish(this: mut<Demand>, headers: Headers, rows: mut<ProgramRows>): void {
        design();
    }

    comptimeBody(id: ExternalId): InstanceId | null {
        design();
    }

    instance(key: InstanceKey): InstanceId | null {
        design();
    }

    required(key: InstanceKey): InstanceId {
        design();
    }

    receiver(node: NodeId): NodeId | null {
        design();
    }

    method(callee: NodeId): Span {
        design();
    }

    span(node: NodeId): Span {
        design();
    }
}
