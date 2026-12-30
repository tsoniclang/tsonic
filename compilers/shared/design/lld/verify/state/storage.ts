/** [lld]
 * Owns: The regions and cells of one body: types, shared cells below arrays and unions, where a path stops
 * Excludes: Loans
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Body } from "../../core/bodies/body.js";
import type { FieldStep, SharedStep } from "../../core/storage/place.js";
import { type SlotId } from "../../core/storage/slot.js";
import { type Region, type RegionId, Regions } from "../../flow/regions.js";
import { type borrow, type mut, type uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Evidence, Placing } from "./evidence.js";

export class Storage {
    private readonly body: borrow<Body, body>;
    readonly evidence: borrow<Evidence, evidence>;
    regions: Regions;
    work: uint32;

    constructor(body: Body, evidence: Evidence) {
        design();
    }

    bare(id: SlotId): boolean {
        design();
    }

    slot(this: mut<Storage>, id: SlotId): RegionId {
        design();
    }

    joined(this: mut<Storage>, token: SlotId): RegionId {
        design();
    }

    untilJoin(cell: RegionId): boolean {
        design();
    }

    typeOf(region: RegionId): TypeId | null {
        design();
    }

    stays(region: RegionId): boolean {
        design();
    }

    placing(this: mut<Storage>, outer: TypeId, seen: TypeId | null): Placing {
        design();
    }

    loose(region: RegionId): boolean {
        design();
    }
    unknown(region: RegionId): boolean {
        design();
    }

    around(region: RegionId): RegionId {
        design();
    }

    typed(this: mut<Storage>, region: RegionId, type: TypeId): RegionId {
        design();
    }

    inner(this: mut<Storage>, region: RegionId, type: TypeId | null): RegionId {
        design();
    }

    field(this: mut<Storage>, region: RegionId, position: uint32, type: TypeId, owned: boolean): RegionId {
        design();
    }

    part(this: mut<Storage>, region: RegionId, owner: TypeId, step: FieldStep, owned: boolean): RegionId {
        design();
    }

    shared(this: mut<Storage>, region: RegionId, step: SharedStep): RegionId {
        design();
    }

    element(this: mut<Storage>, region: RegionId, owner: TypeId, index: uint32 | null, type: TypeId): RegionId {
        design();
    }

    half(this: mut<Storage>, region: RegionId, split: uint32, second: boolean): RegionId {
        design();
    }

    target(this: mut<Storage>, cell: RegionId): RegionId {
        design();
    }

    closed(region: RegionId): boolean {
        design();
    }

    cell(this: mut<Storage>, region: RegionId): RegionId {
        design();
    }

    holder(region: RegionId): RegionId | null {
        design();
    }

    noSource(region: RegionId): boolean {
        design();
    }

    lends(cell: RegionId): boolean {
        design();
    }

    unsaid(cell: RegionId): boolean {
        design();
    }

    first(root: uint32): RegionId | null {
        design();
    }
    after(cell: RegionId): RegionId | null {
        design();
    }

    position(this: mut<Storage>, value: RegionId, type: TypeId, position: uint32): RegionId {
        design();
    }

    all(this: mut<Storage>, region: RegionId, type: TypeId, owned: boolean): IdList<Region> {
        design();
    }

    gather(this: mut<Storage>, region: RegionId, type: TypeId, owned: boolean, result: mut<IdList<Region>>): void {
        design();
    }

    ofSlot(this: mut<Storage>, id: SlotId): IdList<Region> {
        design();
    }

    given(root: uint32): boolean {
        design();
    }

    /** [lld] The nearest enclosing loan target, or null in independent storage. */
    container(region: RegionId): RegionId | null {
        design();
    }

    behind(region: RegionId): boolean {
        design();
    }

    exact(region: RegionId): boolean {
        design();
    }
}
