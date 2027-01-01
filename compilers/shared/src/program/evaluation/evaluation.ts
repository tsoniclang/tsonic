import { codeOf } from "../../evaluate/state/frame.js";
import { Machine } from "../../evaluate/state/machine.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Id } from "../../base/identity/id.js";
import type { PairIndex } from "../../base/identity/pair-index.js";
import type { ChangedElement, Constant, ConstantId } from "../../core/storage/constant.js";
import type { Delivery } from "../../core/storage/delivery.js";
import type { Closure, Instance } from "../../core/bodies/function.js";
import type { ClosureId, DeliveryId, ExternalId, InstanceId, ModuleConstantId } from "../../core/storage/key.js";
import type { Cleanup, CleanupPart, Field } from "../../core/storage/layout.js";
import type { Run, ProgramPool } from "../../core/storage/run.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { Source } from "../../evaluate/state/source.js";
import { type borrow, Error, type uint32 } from "../../platform/core.js";
import type { Descriptions } from "../../types/rows/described.js";
import type { Types } from "../../types/formation/formation.js";
import type { Quotations } from "../../types/formation/quotations.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Demand } from "../applications/demand.js";
import type { ProgramRows } from "../rows/program.js";
import type { EvaluationRoot } from "./private.js";

// The language of the interpreter is verified core. The request and its callees share a private id space.
export class Evaluation implements Source {
    private readonly rows: borrow<ProgramRows, rows>;
    private readonly table: borrow<Types, types>;
    private readonly root: EvaluationRoot;

    private readonly calls: borrow<Demand, calls>;
    private readonly answers: borrow<PairIndex, ready>;

    constructor(rows: ProgramRows, types: Types, root: EvaluationRoot, ready: PairIndex, calls: Demand) {
        this.calls = calls;
        this.answers = ready;
        this.rows = rows;
        this.table = types;
        this.root = root;
    }

    request(): borrow<Verified> {
        return this.rows.instances.at(this.root.instance).code;
    }
    operand(): boolean {
        return this.root.operand;
    }
    comptimeBody(id: ExternalId): InstanceId | null {
        return this.calls.comptimeBody(id);
    }

    ready(id: InstanceId): boolean {
        return id.position < this.rows.instances.count();
    }
    instance(id: InstanceId): borrow<Instance, this> {
        return this.rows.instances.at(id);
    }
    closure(id: ClosureId): borrow<Closure, this> {
        return this.rows.closures.at(id);
    }

    constant(id: ModuleConstantId): ConstantId | null {
        const position = this.answers.lookup(id.position, 0);
        return position === null ? null : new Id<Constant>(position);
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
    descriptions(): borrow<Descriptions> {
        return this.rows.descriptions;
    }
    quotations(): borrow<Quotations> {
        return this.table.quoted.rows;
    }
    types(): borrow<Types> {
        return this.table;
    }
}

export class Running {
    readonly position: uint32;
    machine: Machine;

    constructor(position: uint32) {
        this.position = position;
        this.machine = new Machine();
    }
}

export function current(machine: Machine, source: Evaluation): NodeId {
    const id = machine.current;
    if (id === null) {
        throw new Error("Expected a suspended read");
    }
    const code = codeOf(source, machine.frame().code);
    return code.body.rows.operations.at(id).origin.node;
}
