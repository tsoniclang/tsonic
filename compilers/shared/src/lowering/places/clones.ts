import { IdList } from "../../base/identity/list.js";
import { type Body, Result } from "../../core/bodies/body.js";
import { Builder } from "../../core/bodies/builder.js";
import { Begin, Complete, Widen } from "../../core/operations/build.js";
import { Call } from "../../core/operations/call.js";
import { Test } from "../../core/operations/compute.js";
import { Choose, Leave, ReturnExit } from "../../core/operations/control.js";
import type { OperationRow } from "../../core/operations/operation.js";
import { Borrow, Copy, Write } from "../../core/operations/transfer.js";
import { Block } from "../../core/storage/block.js";
import type { InstanceId } from "../../core/storage/key.js";
import type { Origin } from "../../core/storage/origin.js";
import { ArmStep, FieldStep, Place, type PlaceId, type Step, stepType, TargetStep } from "../../core/storage/place.js";
import { type SlotId, SlotName } from "../../core/storage/slot.js";
import { type borrow, move, type mut, type uint32 } from "../../platform/core.js";
import { ownedPassing, readPassing, type TypeId } from "../../types/rows/type-rows.js";

// Part 26 §3. The application supplies the already reserved component calls in construction order.
export interface Components {
    count(): uint32;
    type(position: uint32): TypeId;
    lent(position: uint32): boolean;
    target(position: uint32): InstanceId | null;
}

function source(builder: mut<Builder>, input: SlotId, part: FieldStep | ArmStep | null, lent: boolean): PlaceId {
    let path = new IdList<Step>();
    const type = builder.rows.slots.at(input).type;
    path.append(builder.rows.steps.add(new TargetStep(type)));
    if (part !== null) {
        path.append(builder.rows.steps.add(part));
        if (lent) {
            path.append(builder.rows.steps.add(new TargetStep(stepType(part))));
        }
    }
    const steps = builder.rows.pool.run(path);
    return builder.rows.places.add(new Place(input, steps, part === null ? type : stepType(part)));
}

class Construction {
    private readonly origin: Origin;
    private readonly input: SlotId;
    private readonly result: SlotId;
    private readonly parts: borrow<Components, parts>;

    constructor(origin: Origin, input: SlotId, result: SlotId, parts: Components) {
        this.origin = origin;
        this.input = input;
        this.result = result;
        this.parts = parts;
    }

    private component(
        builder: mut<Builder>,
        block: mut<IdList<OperationRow>>,
        place: PlaceId,
        position: uint32,
    ): SlotId {
        const lent = this.parts.lent(position);
        const target = this.parts.target(position);
        const origin = this.origin;
        const type = builder.rows.places.at(place).type;
        const scope = builder.root;
        if (!lent && target === null) {
            const value = builder.temporary(type, scope);
            builder.append(block, origin, new Copy(value, place));
            return value;
        }
        const loan = builder.loan(type, readPassing, scope);
        builder.append(block, origin, new Borrow(loan, place, readPassing, type));
        if (target === null) {
            return loan;
        }
        const result = builder.temporary(type, scope);
        const given = builder.rows.taken.add(loan);
        const args = builder.rows.pool.single(given);
        builder.append(block, origin, new Call(result, target, args));
        return result;
    }

    fields(builder: mut<Builder>, block: mut<IdList<OperationRow>>): void {
        const origin = this.origin;
        const input = this.input;
        const result = this.result;
        const parts: borrow<Components> = this.parts;
        const type = builder.rows.slots.at(input).type;
        builder.append(block, origin, new Begin(result, type));
        for (let i: uint32 = 0; i < parts.count(); i += 1) {
            const field = new FieldStep(i, parts.type(i));
            const lent = parts.lent(i);
            const from = source(builder, input, field, lent);
            const value = this.component(builder, block, from, i);
            const step = builder.rows.steps.add(field);
            const path = builder.rows.pool.single(step);
            const to = builder.rows.places.add(new Place(result, path, field.type));
            builder.append(block, origin, new Write(to, value, null));
        }
        builder.append(block, origin, new Complete(result));
    }

    arms(builder: mut<Builder>, block: mut<IdList<OperationRow>>, logical: TypeId): void {
        const origin = this.origin;
        const input = this.input;
        const result = this.result;
        const parts: borrow<Components> = this.parts;
        const type = builder.rows.slots.at(input).type;
        const subject = source(builder, input, null, false);
        for (let i: uint32 = 0; i < parts.count(); i += 1) {
            const arm = parts.type(i);
            const last = i + 1 === parts.count();
            const scope = builder.root;
            const test = last ? null : builder.temporary(logical, scope);
            if (test !== null) {
                const match = builder.rows.pool.single(arm);
                builder.append(block, origin, new Test(test, subject, match, null, type));
            }
            let branch = new IdList<OperationRow>();
            const from = source(builder, input, new ArmStep(arm), false);
            const value = this.component(builder, branch, from, i);
            builder.append(branch, origin, new Widen(result, arm, type, value));
            builder.append(branch, origin, new Leave(new ReturnExit(result)));
            if (test === null) {
                for (let j: uint32 = 0; j < branch.count(); j += 1) {
                    block.append(branch.at(j));
                }
            } else {
                const condition = builder.place(test);
                const yes = builder.rows.block(branch);
                builder.append(block, origin, new Choose(condition, yes, new Block(0, 0)));
            }
        }
    }
}

export function cloneBody(origin: Origin, type: TypeId, parts: Components, logical: TypeId | null): Body {
    let builder = new Builder();
    const input = builder.input(type, readPassing, new SlotName(null, origin));
    const result = builder.result(type, ownedPassing);
    const body = new Construction(origin, input, result, parts);
    let block = new IdList<OperationRow>();
    if (logical === null) {
        body.fields(builder, block);
        builder.append(block, origin, new Leave(new ReturnExit(result)));
    } else {
        body.arms(builder, block, logical);
    }
    const root = builder.rows.block(block);
    return move(builder).finish(root, new Result(type, ownedPassing));
}
