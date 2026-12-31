/** [lld]
 * Owns: Module rows and source locations for origins
 * Excludes: Writing diagnostics
 * Keep the use of a canonical calculation at its own requesting node and span. Do not recover an
 * origin by indexing the first occurrence of an equal term.
 * Attribute each dynamic conversion call to the expression that
 * demanded it. In its made body preserve the predicate declaration as
 * related context. Do not attribute a later use to the first caller.
 */

import { design } from "../../design.js";
import type { Arena } from "../../base/identity/arena.js";
import { IdList } from "../../base/identity/list.js";
import { Table } from "../../base/identity/table.js";
import type { Units } from "../../base/text/units.js";
import { type Target } from "../../core/operations/call.js";
import { type Bound } from "../../core/operations/compute.js";
import { type Constant, type ConstantId } from "../../core/storage/constant.js";
import { type BodyForm } from "../../core/bodies/function.js";
import { type BodyId, type DeliveryId, type ExternalId, type InstanceId, InstanceKey } from "../../core/storage/key.js";
import { type Field } from "../../core/storage/layout.js";
import { type Origin } from "../../core/storage/origin.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { Locations, type Sites } from "../../instances/checks.js";
import { type List } from "../../platform/list.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Lines } from "../../source/position.js";
import type { ModuleKey } from "../../source/project.js";
import { Span } from "../../source/span.js";
import type { Node, NodeList } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type Input, type TypeId } from "../../types/rows/type-rows.js";
import { type Duty, type Evidence, LoanPosition, OriginPromise, type Placing } from "../../verify/state/evidence.js";
import { supplies } from "./targets.js";
import type { Demand } from "./demand.js";
import type { Externals } from "../rows/externals.js";
import { fits } from "../types/placement.js";
import { Module, Site } from "../rows/boundary.js";

export function sites(
    syntax: Syntax,
    offsets: List<Units>,
    texts: NodeList,
    modules: mut<Table<ModuleKey, Module>>,
): Table<Node, Site> {
    design();
}

export function lines(syntax: Syntax, offsets: List<Units>): List<Lines> {
    design();
}

export class DimensionSites implements Sites {
    constructor(bindings: Bindings, externals: Externals) {
        design();
    }

    excludes(target: ExternalId, input: uint32): boolean {
        design();
    }

    refused(target: ExternalId, origin: Origin, reports: mut<Reports>): boolean {
        design();
    }

    input(origin: Origin, target: ExternalId, position: uint32): Locations {
        design();
    }

    index(row: Bound, origin: Origin): Locations {
        design();
    }

    typeArgument(origin: Origin, input: uint32): Locations {
        design();
    }

    part(origin: Origin, input: uint32): Locations {
        design();
    }

    /** [lld] The entire operation, including a unary operator and its operand. */
    operation(origin: Origin): Span {
        design();
    }

    shift(origin: Origin): Locations {
        design();
    }

    array(origin: Origin): Span {
        design();
    }

    lacking(origin: Origin): Finding {
        design();
    }
}

export class BodyEvidence implements Evidence {
    constructor(constants: Arena<Constant>, demand: Demand, headers: Headers, self: BodyId | null) {
        design();
    }

    span(origin: Origin): Span {
        design();
    }

    place(origin: Origin): Span {
        design();
    }

    filled(origin: Origin): Span {
        design();
    }
    root(origin: Origin): Span {
        design();
    }
    member(origin: Origin, depth: uint32): Span {
        design();
    }

    method(origin: Origin): Span | null {
        design();
    }

    declaration(name: Origin): Span {
        design();
    }

    singleUseRoot(): boolean {
        design();
    }

    constantType(id: ConstantId): TypeId {
        design();
    }

    truth(constant: ConstantId): boolean | null {
        design();
    }

    index(constant: ConstantId): uint32 | null {
        design();
    }

    loanCount(type: TypeId): uint32 {
        design();
    }

    loan(type: TypeId, position: uint32): LoanPosition {
        design();
    }

    loanField(type: TypeId, position: uint32, depth: uint32): uint32 {
        design();
    }

    openLoans(type: TypeId): boolean {
        design();
    }

    fits(place: TypeId, seen: TypeId): boolean {
        design();
    }
    placing(outer: TypeId, seen: TypeId | null): Placing {
        design();
    }

    lasting(type: TypeId): boolean {
        design();
    }

    inputCount(type: TypeId): uint32 {
        design();
    }
    input(type: TypeId, position: uint32): Input {
        design();
    }

    parameter(body: BodyId | ExternalId, position: uint32): Span | null {
        design();
    }

    named(body: InstanceId): Span {
        design();
    }

    returns(target: Target, callee: TypeId | null): boolean {
        design();
    }

    promiseCount(target: Target | null, callee: TypeId | null): uint32 {
        design();
    }

    promise(target: Target | null, callee: TypeId | null, position: uint32): OriginPromise {
        design();
    }

    ownPromiseCount(): uint32 {
        design();
    }
    ownPromise(position: uint32): OriginPromise {
        design();
    }

    terminal(): boolean {
        design();
    }
    hook(): boolean {
        design();
    }
    routine(): Span {
        design();
    }

    form(): BodyForm {
        design();
    }

    isAbsence(type: TypeId): boolean {
        design();
    }
    isNever(type: TypeId): boolean {
        design();
    }

    taskResult(type: TypeId): TypeId | null {
        design();
    }

    mayFail(external: ExternalId): boolean {
        design();
    }
    executionMayFail(external: ExternalId): boolean {
        design();
    }
    closeMayFail(external: ExternalId): boolean {
        design();
    }
    externalName(external: ExternalId): string {
        design();
    }
    independent(external: ExternalId): boolean {
        design();
    }

    supplies(external: ExternalId): boolean {
        design();
    }
    methods(delivery: DeliveryId): IdList<InstanceKey> {
        design();
    }

    replaces(target: Target, input: uint32): boolean {
        design();
    }

    launches(target: Target): boolean {
        design();
    }

    keeps(target: Target, input: uint32): boolean {
        design();
    }

    stores(target: Target): boolean {
        design();
    }

    supplied(constant: ConstantId): InstanceId | ExternalId | null {
        design();
    }

    obliged(type: TypeId): Span | null {
        design();
    }

    unreliable(type: TypeId): boolean {
        design();
    }
    doubtful(type: TypeId): boolean {
        design();
    }
    conceals(type: TypeId): boolean {
        design();
    }

    hooks(type: TypeId): IdList<InstanceKey> {
        design();
    }

    errorType(): TypeId {
        design();
    }
    delayed(type: TypeId): boolean {
        design();
    }
    /** [lld] Read NativeSlots.waitsForAsyncEnd from this project's admitted items. Null slots mean immediate release. */
    waitsAtEnd(type: TypeId, closing: boolean): boolean {
        design();
    }
    excludesSuspension(type: TypeId): boolean {
        design();
    }

    duty(type: TypeId): Duty {
        design();
    }
    inside(type: TypeId): TypeId | null {
        design();
    }
    element(type: TypeId): TypeId | null {
        design();
    }
    partial(type: TypeId): boolean {
        design();
    }
    armCount(type: TypeId): uint32 {
        design();
    }
    arm(type: TypeId, position: uint32): TypeId {
        design();
    }
    noSource(type: TypeId, position: uint32): boolean {
        design();
    }
    fieldCount(type: TypeId): uint32 {
        design();
    }
    field(type: TypeId, position: uint32): Field {
        design();
    }
}
