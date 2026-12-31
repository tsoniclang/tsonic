/** [lld]
 * Owns: `Evidence` describes the source and constants. `constantType(id)` gives the type at the use. The shared
 *   `core/storage/constant.storedType(row)` reads the type carried by the row, with null only for text. In that case
 *   use the prepared string type.
 * Excludes: Reports
 */

import { design } from "../../design.js";
import type { Points } from "./recording.js";
import type { IdList } from "../../base/identity/list.js";
import type { Target } from "../../core/operations/call.js";
import type { ConstantId } from "../../core/storage/constant.js";
import type { BodyForm } from "../../core/bodies/function.js";
import type { BodyId, DeliveryId, ExternalId, InstanceId, InstanceKey } from "../../core/storage/key.js";
import type { Field } from "../../core/storage/layout.js";
import type { Origin } from "../../core/storage/origin.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { Input, PassingMode, TypeId } from "../../types/rows/type-rows.js";

class Duty implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Duty): boolean {
        design();
    }
}

export type { Duty };

export const dutyNothing = new Duty("nothing");
export const dutyPlain = new Duty("plain");
export const dutyRelease = new Duty("release");
export const dutyFinish = new Duty("finish");

export class LoanPosition implements ImplicitlyCopyable {
    readonly access: PassingMode;
    readonly cleanup: boolean;
    readonly depth: uint32;
    readonly open: boolean;

    constructor(access: PassingMode, cleanup: boolean, depth: uint32, open: boolean) {
        design();
    }
}

export class OriginPromise implements ImplicitlyCopyable {
    readonly result: uint32;
    readonly input: uint32;
    readonly source: uint32 | null;
    readonly access: PassingMode;
    readonly certain: boolean;

    constructor(result: uint32, input: uint32, source: uint32 | null, access: PassingMode, certain: boolean) {
        design();
    }
}

/** [lld] A placement path may cross a loan, the contents of an UnsafeCell, or both. */
export class PlacingPath implements ImplicitlyCopyable {
    readonly behind: boolean;
    readonly interior: boolean;
    constructor(behind: boolean, interior: boolean) {
        design();
    }
}

export class Placing implements ImplicitlyCopyable {
    readonly holds: boolean;
    readonly lasts: boolean;
    readonly nested: boolean;
    readonly behind: boolean;
    readonly interior: boolean;
    readonly work: uint32;

    constructor(holds: boolean, lasts: boolean, nested: boolean, path: PlacingPath, work: uint32) {
        design();
    }
}

export interface Evidence {
    span(origin: Origin): Span;
    filled(origin: Origin): Span;
    place(origin: Origin): Span;
    root(origin: Origin): Span;
    member(origin: Origin, depth: uint32): Span;
    method(origin: Origin): Span | null;
    declaration(name: Origin): Span;
    singleUseRoot(): boolean;
    truth(constant: ConstantId): boolean | null;
    index(constant: ConstantId): uint32 | null;
    terminal(): boolean;
    hook(): boolean;
    routine(): Span;
    errorType(): TypeId;
    constantType(id: ConstantId): TypeId;
    form(): BodyForm;
    isNever(type: TypeId): boolean;
    isAbsence(type: TypeId): boolean;
    taskResult(type: TypeId): TypeId | null;
    replaces(target: Target, input: uint32): boolean;
    launches(target: Target): boolean;
    keeps(target: Target, input: uint32): boolean;
    mayFail(external: ExternalId): boolean;
    executionMayFail(external: ExternalId): boolean;
    closeMayFail(external: ExternalId): boolean;
    externalName(external: ExternalId): string;
    independent(external: ExternalId): boolean;
    supplies(external: ExternalId): boolean;
    methods(delivery: DeliveryId): IdList<InstanceKey>;
    supplied(constant: ConstantId): InstanceId | ExternalId | null;
    duty(type: TypeId): Duty;
    obliged(type: TypeId): Span | null;
    stores(target: Target): boolean;
    unreliable(type: TypeId): boolean;
    delayed(type: TypeId): boolean;
    /** [lld] At a semantic release, require both BodyForm.mayWaitAtEnd and a waiting target protocol. */
    waitsAtEnd(type: TypeId, closing: boolean): boolean;
    doubtful(type: TypeId): boolean;
    conceals(type: TypeId): boolean;
    hooks(type: TypeId): IdList<InstanceKey>;
    excludesSuspension(type: TypeId): boolean;
    noSource(type: TypeId, position: uint32): boolean;
    fieldCount(type: TypeId): uint32;
    field(type: TypeId, position: uint32): Field;
    element(type: TypeId): TypeId | null;
    inside(type: TypeId): TypeId | null;
    partial(type: TypeId): boolean;
    armCount(type: TypeId): uint32;
    arm(type: TypeId, position: uint32): TypeId;
    loanCount(type: TypeId): uint32;
    loan(type: TypeId, position: uint32): LoanPosition;
    loanField(type: TypeId, position: uint32, depth: uint32): uint32;
    openLoans(type: TypeId): boolean;
    lasting(type: TypeId): boolean;
    fits(place: TypeId, seen: TypeId): boolean;
    placing(outer: TypeId, seen: TypeId | null): Placing;
    inputCount(type: TypeId): uint32;
    input(type: TypeId, position: uint32): Input;
    parameter(body: BodyId | ExternalId, position: uint32): Span | null;
    named(body: InstanceId): Span;
    returns(target: Target, callee: TypeId | null): boolean;
    promiseCount(target: Target | null, callee: TypeId | null): uint32;
    promise(target: Target | null, callee: TypeId | null, position: uint32): OriginPromise;
    ownPromiseCount(): uint32;
    ownPromise(position: uint32): OriginPromise;
}

export interface ComparisonAnswers {
    count(): uint32;
    pointAt(index: uint32): uint32;
    accounts(index: uint32, edge: uint32): boolean;
    settledAt(index: uint32): boolean;
    complete(): boolean;
}

export function verifyComparisons(points: Points, answers: ComparisonAnswers): void {
    design();
}
