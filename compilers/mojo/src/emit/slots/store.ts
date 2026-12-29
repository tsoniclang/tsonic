import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { OperationId } from "@core/operations/operation";
import type { Slot, SlotId } from "@core/storage/slot";
import { type borrow, Error, type mut, type uint32 } from "@platform/core";
import { Binding } from "../../tree/binding.js";
import { receiver } from "../../tree/expression.js";
import { Assign, Evaluate, Return, Variable } from "../../tree/statement.js";
import { type ExpressionId, invoke0, method1, reference, take, typeValue } from "../frame/expression.js";
import { type Frame, heldAs, heldValue, holding } from "../frame/frame.js";
import type { Homes } from "./home.js";
import { inputSlot } from "./incoming.js";
import type { Levels } from "./level.js";
import { declare, whole } from "./operand.js";
import type { Plan } from "./plan.js";
import type { Source } from "../frame/source.js";
import { contentType, storeType } from "../types/typing.js";

// The variables that are declared before an operation without a value.
export class Declarations {
    // One more than a slot, or zero.
    private first: Uint32Vector;
    private groups: Uint32Vector;
    private next: Uint32Vector;

    constructor(source: Source, plan: Plan) {
        const slots = source.code.body.slotCount();
        this.first = zeros(source.code.body.operationCount());
        this.next = zeros(slots);
        this.groups = zeros(plan.points.count === 0 ? 0 : plan.outline.count());
        const levels: borrow<Levels> = plan.levels;
        for (let position = slots; position > 0; position -= 1) {
            const slot = new Id<Slot>(position - 1);
            if (source.object !== null && slot.same(source.object)) {
                continue;
            }
            const spot = plan.variables.at(slot);
            if (spot === null || source.empty(slot) || !plan.variables.declared(source, slot)) {
                continue;
            }
            if (plan.homes.field(slot) || (plan.variables.begins(slot) && !plan.homes.stored(slot))) {
                continue;
            }
            if (plan.homes.local(slot)) {
                this.next.replace(slot.position, this.groups.at(spot.block));
                this.groups.replace(spot.block, slot.position + 1);
                continue;
            }
            const operation = levels.at(spot);
            this.next.replace(slot.position, this.first.at(operation.position));
            this.first.replace(operation.position, slot.position + 1);
        }
    }

    enter(frame: mut<Frame>, source: Source, plan: Plan, first: OperationId): void {
        const block = plan.levels.operation(first).block;
        for (let link = this.groups.at(block); link !== 0; link = this.next.at(link - 1)) {
            store(frame, source, plan.homes, new Id<Slot>(link - 1));
        }
    }

    write(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId): void {
        for (let link = this.first.at(id.position); link !== 0; link = this.next.at(link - 1)) {
            const slot = new Id<Slot>(link - 1);
            if (homes.stored(slot)) {
                store(frame, source, homes, slot);
            } else {
                declare(frame, source, slot, null);
            }
        }
    }
}

// The variable of a slot that Mojo cannot follow, without a value.
export function store(frame: mut<Frame>, source: Source, homes: Homes, slot: SlotId): void {
    const row = source.slot(slot);
    const inside = contentType(frame.link, row.type, row.content);
    const type = storeType(frame.link, inside, homes.keeps(slot));
    const binding = frame.link.tree.bindings.add(new Binding(source.wanted(slot)));
    const callee = typeValue(frame.link.tree, type);
    const empty = invoke0(frame.link.tree, callee);
    frame.statement(new Variable(binding, type, empty));
    const name = reference(frame.link.tree, binding);
    const held = heldAs(frame.link, row.type, row.content);
    frame.bindSpace(slot, name, held, homes.keeps(slot));
}

function fill(frame: mut<Frame>, slot: SlotId, given: ExpressionId): void {
    const space = frame.space(slot);
    if (space === null) {
        throw new Error("A slot without its space");
    }
    const filled = method1(frame.link.tree, space, "fill", given);
    frame.statement(new Evaluate(filled, true));
}

// An input that Mojo cannot follow goes into a `Space` or a `Keep`.
export function house(frame: mut<Frame>, source: Source, homes: Homes): void {
    const object = source.object;
    // A device routine is a free function. Its constructor fills the result in its own storage.
    if (object !== null && (frame.link.gpu.device !== null || homes.stored(object))) {
        store(frame, source, homes, object);
    }
    for (let position: uint32 = 0; position < source.code.body.inputs.count; position += 1) {
        const slot = inputSlot(source, position);
        if (!homes.stored(slot)) {
            continue;
        }
        const row = source.slot(slot);
        const input = whole(frame, source, slot);
        const held = heldAs(frame.link, row.type, row.content);
        const given = holding(frame.link, input, held);
        store(frame, source, homes, slot);
        fill(frame, slot, given);
    }
}

// The slot of an error that an `except` has under this name.
export function caught(frame: mut<Frame>, source: Source, homes: Homes, slot: SlotId, binding: Id<Binding>): void {
    if (!homes.stored(slot)) {
        return frame.bind(slot, binding, heldValue);
    }
    if (frame.space(slot) === null) {
        store(frame, source, homes, slot);
    }
    const error = reference(frame.link.tree, binding);
    const value = take(frame.link.tree, error);
    fill(frame, slot, value);
}

// Transfer the completed object once, after the releases on the successful exit.
export function finishObject(frame: mut<Frame>, source: Source): boolean {
    const object = source.object;
    if (object === null || frame.space(object) === null) {
        return false;
    }
    const finished = whole(frame, source, object);
    if (frame.link.gpu.device !== null) {
        frame.statement(new Return(finished));
        return true;
    }
    const self = frame.link.tree.expressions.add(receiver);
    frame.statement(new Assign(self, finished));
    return false;
}
