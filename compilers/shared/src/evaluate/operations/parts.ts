import { Advance, Element, Produce } from "../../core/operations/control.js";
import { scalarAt as characterAt, unitLength } from "../../platform/strings.js";
import { unitWidth } from "../../platform/text.js";
import { Id } from "../../base/identity/id.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { type NamedElement, type Parts, partsOf, Unpack, type UnpackList } from "../../core/operations/parts.js";
import type { SlotId } from "../../core/storage/slot.js";
import { Split } from "../../core/operations/split.js";
import type { Verified } from "../../core/bodies/verified.js";
import { domainUInt32 } from "../../names/declarations/standard.js";
import { NumericBits } from "../../platform/bits.js";
import { type borrow, Error, is, type mut, type uint32 } from "../../platform/core.js";
import { kindList } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { type Fault, faultBounds } from "../../types/domains/operators.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { Account } from "../state/account.js";
import { isUnion, zeroOf } from "../state/constants.js";
import { countAt, location } from "./lists.js";
import { give, present, scalarAt, slotCell, Spot, takeSlot } from "../state/location.js";
import type { Machine } from "../state/machine.js";
import type { Source } from "../state/source.js";
import { Cell, TextValue, type ObjectId, ObjectMark, plainCell, SlicePlace } from "../state/value.js";

function unpack(machine: mut<Machine>, code: Verified, object: ObjectId, operation: Unpack): void {
    if (machine.memory.count(object) !== operation.parts.count) {
        throw new Error("A value is taken apart with other fields");
    }
    for (let position: uint32 = 0; position < operation.parts.count; position += 1) {
        const cell = machine.memory.read(object, position);
        give(machine, code.body.rows.pool.at(operation.parts, position), cell);
    }
}

// The elements of an array or a list, and the operation that divides them.
class Elements {
    private readonly rows: borrow<BodyRows, rows>;
    private readonly row: UnpackList;
    private readonly object: ObjectId;

    constructor(rows: BodyRows, row: UnpackList, object: ObjectId) {
        this.rows = rows;
        this.row = row;
        this.object = object;
    }

    private named(position: uint32): NamedElement {
        return this.rows.elements.at(this.rows.pool.at(this.row.named, position));
    }

    // How many of the elements have a name.
    private found(count: uint32): uint32 {
        let result: uint32 = 0;
        while (result < this.row.named.count && this.named(result).position < count) {
            result += 1;
        }
        return result;
    }

    // An array or a list with place for so many elements. Null without a slot, or if the account does not have enough.
    private open(
        machine: mut<Machine>,
        source: Source,
        account: mut<Account>,
        slot: SlotId | null,
        count: uint32,
    ): ObjectId | null {
        if (slot === null || !account.takeSteps(count) || !account.takeObject(count)) {
            return null;
        }
        const growing = source.types().kind(this.rows.slots.at(slot).type).same(kindList);
        const object = growing ? machine.memory.open(count) : machine.memory.make(count);
        give(machine, slot, plainCell(object));
        return object;
    }

    // An element that a list does not have is `null`. The slot of a list has a type with `null`, so the element can need its arm.
    private name(machine: mut<Machine>, types: Types, element: TypeId, count: uint32): void {
        for (let next: uint32 = 0; next < this.row.named.count; next += 1) {
            const named = this.named(next);
            const type = this.rows.slots.at(named.slot).type;
            let cell = named.position < count ? machine.memory.read(this.object, named.position) : zeroOf(types, type);
            if (cell === null) {
                throw new Error("Expected a slot for an element that can be missing");
            }
            if (cell.arm === null && isUnion(types, type)) {
                cell = new Cell(cell.value, element);
            }
            give(machine, named.slot, cell);
        }
    }

    // The elements without a name. Those behind the last position follow the ones in gaps if there is no list for them.
    private keep(machine: mut<Machine>, count: uint32, skipped: ObjectId | null, tail: ObjectId | null): void {
        const within = count < this.row.width ? count : this.row.width;
        let named: uint32 = 0;
        let next: uint32 = 0;
        for (let position: uint32 = 0; position < within && skipped !== null; position += 1) {
            if (named < this.row.named.count && this.named(named).position === position) {
                named += 1;
                continue;
            }
            const cell = machine.memory.read(this.object, position);
            machine.memory.write(skipped, next, cell);
            next += 1;
        }
        const behind = tail ?? skipped;
        if (behind === null) {
            return;
        }
        const start: uint32 = tail === null ? next : 0;
        for (let position = within; position < count; position += 1) {
            const cell = machine.memory.read(this.object, position);
            machine.memory.write(behind, start + (position - within), cell);
        }
    }

    divide(machine: mut<Machine>, source: Source, account: mut<Account>, element: TypeId): void {
        const others = this.row.others;
        const count = machine.memory.count(this.object);
        const behind: uint32 = count < this.row.width ? 0 : count - this.row.width;
        const last: uint32 = others.tail === null ? 0 : behind;
        const skipped = this.open(machine, source, account, others.skipped, count - this.found(count) - last);
        const tail = this.open(machine, source, account, others.tail, behind);
        if (account.shortage() !== null) {
            return;
        }
        this.name(machine, source.types(), element, count);
        this.keep(machine, count, skipped, tail);
        const counter = this.row.count;
        if (counter !== null) {
            give(machine, counter, plainCell(Scalar.number(domainUInt32, new NumericBits(0, 0, 0, count))));
        }
    }
}

// Two views of the same elements.
function split(machine: mut<Machine>, source: Source, code: Verified, operation: Split): Fault | null {
    const at = scalarAt(machine, source, code, operation.at).bits.word3;
    const place = location(takeSlot(machine, code, operation.source));
    const count = countAt(machine, source, place);
    if (at > count) {
        if (!operation.fails) {
            throw new Error("A split has failed that cannot fail");
        }
        return faultBounds;
    }
    const whole = is<SlicePlace>(place) ? place.whole : place;
    const start: uint32 = is<SlicePlace>(place) ? place.start : 0;
    give(machine, operation.first, plainCell(new SlicePlace(whole, start, at)));
    give(machine, operation.second, plainCell(new SlicePlace(whole, start + at, count - at)));
    return null;
}

// Takes the value and fills the slots of its parts.
export function divide(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    code: Verified,
    operation: Parts,
): Fault | null {
    if (is<Split>(operation)) {
        return split(machine, source, code, operation);
    }
    const value = partsOf(operation);
    const cell = takeSlot(machine, code, value);
    const object = cell.value;
    if (!is<Id<ObjectMark>>(object)) {
        throw new Error("Expected an object");
    }
    if (is<Unpack>(operation)) {
        unpack(machine, code, object, operation);
        return null;
    }
    const element = source.types().argument(code.body.rows.slots.at(value).type, 0);
    const elements = new Elements(code.body.rows, operation, object);
    elements.divide(machine, source, account, element);
    return null;
}

// A cursor belongs to the loop activation, never to a temporary of a single round.
export function advance(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    code: Verified,
    request: Advance,
): boolean {
    const item = request.item;
    if (is<Produce>(item)) {
        throw new Error("Sequence during evaluation");
    }
    const receiver = slotCell(machine, code, request.source);
    const place = location(receiver);
    const position = machine.traversal(false);
    if (is<Element>(item)) {
        if (position >= countAt(machine, source, place)) {
            return false;
        }
        machine.traversal(true);
        give(machine, item.at, plainCell(Scalar.number(domainUInt32, new NumericBits(0, 0, 0, position))));
    } else {
        const type = code.body.rows.slots.at(request.source).type;
        const cell = present(machine, source, new Spot(place, receiver.arm), type);
        if (cell === null || !is<TextValue>(cell.value)) {
            throw new Error("Expected text");
        }
        const text: borrow<string> = cell.value.text;
        if (position >= unitLength(text)) {
            return false;
        }
        const scalar = characterAt(text, position);
        if (scalar === null) {
            throw new Error("Missing scalar");
        }
        const width = unitWidth(scalar);
        if (!account.takeRead(width)) {
            return false;
        }
        for (let i: uint32 = 0; i < width; i += 1) {
            machine.traversal(true);
        }
        give(machine, item.value, plainCell(Scalar.character(scalar)));
    }
    return true;
}
