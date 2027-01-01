/** [lld]
 * Read paired instances from this private group only. Keep the external identity until invocation.
 * Responsibility: Read the verified rows on behalf of the machine
 */

import { design } from "../../design.js";
import { Machine } from "../../evaluate/state/machine.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { PairIndex } from "../../base/identity/pair-index.js";
import type { ChangedElement, Constant, ConstantId } from "../../core/storage/constant.js";
import type { Delivery } from "../../core/storage/delivery.js";
import type { Closure, Instance } from "../../core/bodies/function.js";
import type { ClosureId, DeliveryId, ExternalId, InstanceId, ModuleConstantId } from "../../core/storage/key.js";
import type { Cleanup, CleanupPart, Field } from "../../core/storage/layout.js";
import type { Run, ProgramPool } from "../../core/storage/run.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { Source } from "../../evaluate/state/source.js";
import { type borrow, type uint32 } from "../../platform/core.js";
import type { Descriptions } from "../../types/rows/described.js";
import type { Types } from "../../types/formation/formation.js";
import type { Quotations } from "../../types/formation/quotations.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Demand } from "../applications/demand.js";
import type { ProgramRows } from "../rows/program.js";
import type { EvaluationRoot } from "./private.js";

export class Evaluation implements Source {
    constructor(rows: ProgramRows, types: Types, root: EvaluationRoot, ready: PairIndex, calls: Demand) {
        design();
    }

    request(): borrow<Verified> {
        design();
    }
    operand(): boolean {
        design();
    }
    comptimeBody(id: ExternalId): InstanceId | null {
        design();
    }

    ready(id: InstanceId): boolean {
        design();
    }
    instance(id: InstanceId): borrow<Instance, this> {
        design();
    }
    closure(id: ClosureId): borrow<Closure, this> {
        design();
    }

    constant(id: ModuleConstantId): ConstantId | null {
        design();
    }

    value(id: ConstantId): Constant {
        design();
    }
    fieldsOf(type: TypeId): Run<Field, ProgramPool> | null {
        design();
    }
    cleanup(type: TypeId): Cleanup | null {
        design();
    }
    delivery(id: DeliveryId): Delivery {
        design();
    }

    field(run: Run<Field, ProgramPool>, position: uint32): Field {
        design();
    }

    part(run: Run<CleanupPart, ProgramPool>, position: uint32): CleanupPart {
        design();
    }

    component(run: Run<Constant, ProgramPool>, position: uint32): ConstantId {
        design();
    }

    change(run: Run<ChangedElement, ProgramPool>, position: uint32): ChangedElement {
        design();
    }

    target(delivery: Delivery, position: uint32): InstanceId {
        design();
    }
    className(type: TypeId): borrow<string, this> {
        design();
    }
    descriptions(): borrow<Descriptions> {
        design();
    }
    quotations(): borrow<Quotations> {
        design();
    }
    types(): borrow<Types> {
        design();
    }
}

export class Running {
    readonly position: uint32;
    machine: Machine;

    constructor(position: uint32) {
        design();
    }
}

export function current(machine: Machine, source: Evaluation): NodeId {
    design();
}
