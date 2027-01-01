import { IdList } from "../../base/identity/list.js";
import { type Body, Result } from "../../core/bodies/body.js";
import { Builder } from "../../core/bodies/builder.js";
import {
    CallPoints,
    ArmValue,
    Call as Invocation,
    Cast,
    Construct,
    type ConstructionPart,
    Field,
    Initializer,
    Projection,
    Read,
    ThroughLoan,
    TypeTest,
} from "../../core/bodies/expressions.js";
import { Child } from "../../core/bodies/links.js";
import { Branch, ReturnValue, Sequence } from "../../core/bodies/statements.js";
import {
    Acquire,
    type BodyStamps,
    Complete as Completed,
    Convert,
    Enter,
    Handoff,
    Install,
    Invoke,
    Leave as Depart,
    Observe,
    SelectPlace,
} from "../../core/bodies/structure.js";
import { Occurrences } from "../frame/occurrences.js";
import { appendRow, createList } from "../../platform/list.js";
import { Begin, Complete, Widen } from "../../core/operations/build.js";
import { Call, type Target } from "../../core/operations/call.js";
import { Test } from "../../core/operations/compute.js";
import { Choose, Leave, ReturnExit } from "../../core/operations/control.js";
import type { OperationRow } from "../../core/operations/operation.js";
import { Borrow, Copy, Write } from "../../core/operations/transfer.js";
import { Block } from "../../core/storage/block.js";
import type { InstanceId } from "../../core/storage/key.js";
import type { Origin } from "../../core/storage/origin.js";
import { ArmStep, FieldStep, Place, type PlaceId, type Step, stepType, TargetStep } from "../../core/storage/place.js";
import { type SlotId, SlotName } from "../../core/storage/slot.js";
import { type borrow, is, move, type mut, type uint32 } from "../../platform/core.js";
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
    let type = builder.rows.slots.at(input).type;
    path.append(builder.rows.steps.add(new TargetStep(type)));
    if (part !== null) {
        const step: Step = part;
        type = stepType(step);
        path.append(builder.rows.steps.add(step));
        if (lent) {
            path.append(builder.rows.steps.add(new TargetStep(type)));
        }
    }
    const steps = builder.rows.pool.run(path);
    return builder.rows.places.add(new Place(input, steps, type));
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

    private referent(builder: mut<Builder>, nodes: mut<Occurrences>): void {
        const type = builder.rows.slots.at(this.input).type;
        nodes.expression(builder, this.origin, type);
        nodes.expression(builder, this.origin, type);
        const root = new Read(builder.binding(this.input), null);
        nodes.endExpression(builder, root, readPassing, null);
        const base = nodes.child(builder.point(new SelectPlace()));
        nodes.endExpression(builder, new Projection<Child>(base, new ThroughLoan(), null), readPassing, null);
    }

    private component(
        builder: mut<Builder>,
        nodes: mut<Occurrences>,
        block: mut<IdList<OperationRow>>,
        part: FieldStep | ArmStep,
        position: uint32,
    ): SlotId {
        const lent = this.parts.lent(position);
        const target = this.parts.target(position);
        const origin = this.origin;
        const scope = builder.root;
        const place = source(builder, this.input, part, lent);
        const type = builder.rows.places.at(place).type;
        if (target !== null) {
            nodes.expression(builder, origin, type);
        }
        if (lent) {
            nodes.expression(builder, origin, type);
        }
        nodes.expression(builder, origin, type);
        this.referent(builder, nodes);
        const base = nodes.child(builder.point(new SelectPlace()));
        const selected: Field | ArmValue = is<FieldStep>(part) ? new Field(position) : new ArmValue(type);
        const mode = lent || target !== null ? readPassing : ownedPassing;
        if (lent) {
            nodes.endExpression(builder, new Projection<Child>(base, selected, null), readPassing, null);
        }
        const slot = mode.owned() ? builder.temporary(type, scope) : builder.loan(type, mode, scope, null);
        const action: Copy | Borrow = mode.owned() ? new Copy(slot, place) : new Borrow(slot, place, mode, type);
        const observe = builder.point(mode.owned() ? new Observe() : new Acquire());
        builder.append(block, origin, action, observe);
        if (lent) {
            const field = nodes.child(observe);
            nodes.endExpression(
                builder,
                new Projection<Child>(field, new ThroughLoan(), mode.owned() ? null : observe),
                mode,
                null,
            );
        } else {
            nodes.endExpression(
                builder,
                new Projection<Child>(base, selected, mode.owned() ? null : observe),
                mode,
                null,
            );
        }
        if (target === null) {
            return slot;
        }
        const result = builder.temporary(type, scope);
        const given = builder.rows.taken.add(slot);
        const args = builder.rows.pool.single(given);
        const handoff = builder.point(new Handoff());
        const inputs = nodes.children(1, handoff);
        const invoke = builder.point(new Invoke());
        builder.append(block, origin, new Call(result, target, args), invoke);
        const call = new Invocation<Child, Target>(
            target,
            null,
            null,
            move(inputs),
            new CallPoints(handoff, invoke, null),
        );
        nodes.endExpression(builder, move(call), ownedPassing, null);
        return result;
    }

    private returned(builder: mut<Builder>, nodes: mut<Occurrences>, block: mut<IdList<OperationRow>>): void {
        const transfer = builder.point(new Depart());
        const value = nodes.child(transfer);
        builder.append(block, this.origin, new Leave(new ReturnExit(this.result)), transfer);
        nodes.endStatement(builder, new ReturnValue<Child>(value, transfer, null));
    }

    fields(builder: mut<Builder>, nodes: mut<Occurrences>, block: mut<IdList<OperationRow>>): void {
        const origin = this.origin;
        const result = this.result;
        const parts: borrow<Components> = this.parts;
        const type = builder.rows.slots.at(this.input).type;
        nodes.statement(builder, origin);
        nodes.expression(builder, origin, type);
        const start = builder.point(new Enter());
        builder.append(block, origin, new Begin(result, type), start);
        let fields = createList<ConstructionPart<Child>>();
        for (let i: uint32 = 0; i < parts.count(); i += 1) {
            const field = new FieldStep(i, parts.type(i));
            const value = this.component(builder, nodes, block, field, i);
            const step = builder.rows.steps.add(field);
            const path = builder.rows.pool.single(step);
            const to = builder.rows.places.add(new Place(result, path, field.type));
            const install = builder.point(new Install());
            builder.append(block, origin, new Write(to, value, null), install);
            appendRow<ConstructionPart<Child>>(fields, new Initializer<Child>(i, nodes.child(install), install));
        }
        const complete = builder.point(new Completed());
        builder.append(block, origin, new Complete(result), complete);
        const value = new Construct<Child>(builder.binding(result), move(fields), complete);
        nodes.endExpression(builder, move(value), ownedPassing, null);
        this.returned(builder, nodes, block);
    }

    arms(builder: mut<Builder>, nodes: mut<Occurrences>, block: mut<IdList<OperationRow>>, logical: TypeId): void {
        const origin = this.origin;
        const result = this.result;
        const parts: borrow<Components> = this.parts;
        const type = builder.rows.slots.at(this.input).type;
        const subject = source(builder, this.input, null, false);
        for (let i: uint32 = 0; i < parts.count(); i += 1) {
            const arm = parts.type(i);
            const last = i + 1 === parts.count();
            const scope = builder.root;
            const test = last ? null : builder.temporary(logical, scope);
            if (test !== null) {
                nodes.statement(builder, origin);
                nodes.expression(builder, origin, logical);
                this.referent(builder, nodes);
                const observe = builder.point(new Observe());
                const input = nodes.child(observe);
                const match = builder.rows.pool.single(arm);
                builder.append(block, origin, new Test(test, subject, match, null, type), observe);
                let types = createList<TypeId>();
                appendRow(types, arm);
                const decision = builder.decision();
                nodes.endExpression(builder, new TypeTest<Child>(input, move(types)), ownedPassing, decision);
            }
            let branch = new IdList<OperationRow>();
            nodes.statement(builder, origin);
            nodes.expression(builder, origin, type);
            const value = this.component(builder, nodes, branch, new ArmStep(arm), i);
            const convert = builder.point(new Convert());
            builder.append(branch, origin, new Widen(result, arm, type, value), convert);
            const operand = nodes.child(convert);
            nodes.endExpression(builder, new Cast<Child>(operand, null, null), ownedPassing, null);
            this.returned(builder, nodes, branch);
            if (test === null) {
                for (let j: uint32 = 0; j < branch.count(); j += 1) {
                    block.append(branch.at(j));
                }
            } else {
                const condition = builder.place(test);
                const yes = builder.rows.block(branch);
                const decision = nodes.decision();
                builder.append(block, origin, new Choose(condition, yes, new Block(0, 0)), decision);
                const taken = nodes.child(decision);
                const body = nodes.branch();
                nodes.endStatement(builder, new Branch<Child>(taken, body, null));
            }
        }
    }
}

export function cloneBody(
    stamps: mut<BodyStamps>,
    origin: Origin,
    type: TypeId,
    parts: Components,
    logical: TypeId | null,
): Body {
    let builder = new Builder(stamps.next());
    let nodes = new Occurrences();
    const input = builder.input(type, readPassing, new SlotName(null, origin));
    const result = builder.result(type, ownedPassing);
    const body = new Construction(origin, input, result, parts);
    let block = new IdList<OperationRow>();
    nodes.statement(builder, origin);
    const enter = builder.point(new Enter());
    if (logical === null) {
        body.fields(builder, nodes, block);
    } else {
        body.arms(builder, nodes, block, logical);
    }
    const sequence = new Sequence(builder.scopeRef(builder.root), nodes.sequence(), enter, builder.point(new Depart()));
    nodes.endStatement(builder, move(sequence));
    const root = builder.rows.block(block);
    return move(builder).finish(root, new Result(type, ownedPassing));
}
