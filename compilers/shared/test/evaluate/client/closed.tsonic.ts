import { Uint32Vector } from "../../../src/base/identity/uint32-vector.js";
import type { ChangedElement, Constant, ConstantId } from "../../../src/core/storage/constant.js";
import type { Delivery } from "../../../src/core/storage/delivery.js";
import type { Closure, Instance } from "../../../src/core/bodies/function.js";
import type { ClosureId, DeliveryId, ExternalId, InstanceId, ModuleConstantId } from "../../../src/core/storage/key.js";
import type { Cleanup, CleanupPart, Field } from "../../../src/core/storage/layout.js";
import type { Run, ProgramPool } from "../../../src/core/storage/run.js";
import type { Verified } from "../../../src/core/bodies/verified.js";
import type { Source } from "../../../src/evaluate/state/source.js";
import { type borrow, is, type uint32 } from "../../../src/platform/core.js";
import type { ProgramRows } from "../../../src/program/rows/program.js";
import type { Descriptions } from "../../../src/types/rows/described.js";
import type { Quotations } from "../../../src/types/formation/quotations.js";
import type { Types } from "../../../src/types/formation/formation.js";
import type { TypeId } from "../../../src/types/rows/type-rows.js";

// The lazy tests expose a completed row only after the machine asks for it.
export class DeferredEntry {
    readonly body: InstanceId;
    instances: Uint32Vector;
    constants: Uint32Vector;

    constructor(body: InstanceId) {
        this.body = body;
        this.instances = new Uint32Vector(0xffff_ffff);
        this.constants = new Uint32Vector(0xffff_ffff);
    }
}

function given(list: Uint32Vector, id: uint32): boolean {
    for (let position: uint32 = 0; position < list.count(); position += 1) {
        if (list.at(position) === id) {
            return true;
        }
    }
    return false;
}

export class ClosedSource implements Source {
    private readonly rows: borrow<ProgramRows, rows>;
    private readonly table: borrow<Types, types>;
    private readonly entry: borrow<InstanceId | DeferredEntry, entry>;

    constructor(rows: ProgramRows, types: Types, entry: InstanceId | DeferredEntry) {
        this.rows = rows;
        this.table = types;
        this.entry = entry;
    }

    request(): borrow<Verified, this> {
        const entry: borrow<InstanceId | DeferredEntry> = this.entry;
        return this.instance(is<DeferredEntry>(entry) ? entry.body : entry).code;
    }
    operand(): boolean {
        return false;
    }
    // Private compile-time bodies are never part of a completed program.
    comptimeBody(_id: ExternalId): InstanceId | null {
        return null;
    }
    ready(instance: InstanceId): boolean {
        const entry: borrow<InstanceId | DeferredEntry> = this.entry;
        return !is<DeferredEntry>(entry) || given(entry.instances, instance.position);
    }
    instance(id: InstanceId): borrow<Instance, this> {
        return this.rows.instances.at(id);
    }
    closure(id: ClosureId): borrow<Closure, this> {
        return this.rows.closures.at(id);
    }
    constant(id: ModuleConstantId): ConstantId | null {
        const entry: borrow<InstanceId | DeferredEntry> = this.entry;
        if (is<DeferredEntry>(entry) && !given(entry.constants, id.position)) {
            return null;
        }
        return this.rows.moduleConstants.at(id).value;
    }
    value(id: ConstantId): Constant {
        return this.rows.constants.at(id);
    }
    fieldsOf(type: TypeId): Run<Field, ProgramPool> | null {
        return this.rows.fieldsOf(type);
    }
    cleanup(type: TypeId): Cleanup | null {
        return this.rows.cleanup(type);
    }
    delivery(id: DeliveryId): Delivery {
        return this.rows.deliveries.at(id);
    }
    field(run: Run<Field, ProgramPool>, position: uint32): Field {
        return this.rows.fields.at(this.rows.pool.at(run, position));
    }
    part(run: Run<CleanupPart, ProgramPool>, position: uint32): CleanupPart {
        return this.rows.parts.at(this.rows.pool.at(run, position));
    }
    component(run: Run<Constant, ProgramPool>, position: uint32): ConstantId {
        return this.rows.pool.at(run, position);
    }
    change(run: Run<ChangedElement, ProgramPool>, position: uint32): ChangedElement {
        return this.rows.changes.at(this.rows.pool.at(run, position));
    }
    target(delivery: Delivery, position: uint32): InstanceId {
        return this.rows.pool.at(delivery.functions, position);
    }
    className(type: TypeId): borrow<string, this> {
        return this.rows.className(type);
    }
    descriptions(): borrow<Descriptions, this> {
        return this.rows.descriptions;
    }
    quotations(): borrow<Quotations, this> {
        return this.table.quoted.rows;
    }
    types(): borrow<Types, this> {
        return this.table;
    }
}
