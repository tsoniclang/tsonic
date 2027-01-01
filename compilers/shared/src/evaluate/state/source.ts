import type { Id } from "../../base/identity/id.js";
import type { IdList } from "../../base/identity/list.js";
import type { ChangedElement, Constant, ConstantId } from "../../core/storage/constant.js";
import type { Delivery } from "../../core/storage/delivery.js";
import type { Closure, Instance } from "../../core/bodies/function.js";
import type { ClosureId, DeliveryId, ExternalId, InstanceId, ModuleConstantId } from "../../core/storage/key.js";
import type { Cleanup, CleanupPart, Field } from "../../core/storage/layout.js";
import type { Run, ProgramPool } from "../../core/storage/run.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { borrow, mut, uint32 } from "../../platform/core.js";
import type { Descriptions } from "../../types/rows/described.js";
import type { Types } from "../../types/formation/formation.js";
import type { Quotations } from "../../types/formation/quotations.js";
import type { TypeId } from "../../types/rows/type-rows.js";

// What the interpreter reads about the program. The driver decides what is ready.
export interface Source {
    // The body to evaluate.
    request(): borrow<Verified, this>;
    // Whether it is the operand of a request. A test around the operand did not run.
    operand(): boolean;
    comptimeBody(id: ExternalId): InstanceId | null;
    ready(instance: InstanceId): boolean;
    instance(id: InstanceId): borrow<Instance, this>;
    closure(id: ClosureId): borrow<Closure, this>;
    // Null if the constant is not evaluated yet.
    constant(id: ModuleConstantId): ConstantId | null;
    value(id: ConstantId): Constant;
    // The fields of a class or a record. Null for other types.
    fieldsOf(type: TypeId): Run<Field, ProgramPool> | null;
    cleanup(type: TypeId): Cleanup | null;
    delivery(id: DeliveryId): Delivery;
    field(run: Run<Field, ProgramPool>, position: uint32): Field;
    part(run: Run<CleanupPart, ProgramPool>, position: uint32): CleanupPart;
    component(run: Run<Constant, ProgramPool>, position: uint32): ConstantId;
    change(run: Run<ChangedElement, ProgramPool>, position: uint32): ChangedElement;
    target(delivery: Delivery, position: uint32): InstanceId;
    className(type: TypeId): borrow<string, this>;
    // What a call of `ast` can show.
    descriptions(): borrow<Descriptions, this>;
    // Their types are closed.
    quotations(): borrow<Quotations, this>;
    types(): borrow<Types, this>;
}

// Takes the rows of a constant that an evaluation has produced. It answers about types as well,
// because the same rows cannot be read through `Source` while they change.
export interface ConstantRows {
    types(): borrow<Types, this>;
    fieldsOf(type: TypeId): Run<Field, ProgramPool> | null;
    // The values of the class are objects with several names.
    shared(type: TypeId): boolean;
    cleanup(type: TypeId): Cleanup | null;
    field(run: Run<Field, ProgramPool>, position: uint32): Field;
    addConstant(this: mut<this>, row: Constant): ConstantId;
    addChange(this: mut<this>, row: ChangedElement): Id<ChangedElement>;
    components(this: mut<this>, ids: IdList<Constant>): Run<Constant, ProgramPool>;
    changes(this: mut<this>, ids: IdList<ChangedElement>): Run<ChangedElement, ProgramPool>;
}
