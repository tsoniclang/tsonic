import { Id } from "../../base/identity/id.js";
import { BuiltInTarget, type Call } from "../../core/operations/call.js";
import { appends, type BuiltIn, builtAdd, builtAppendOwned, builtClear, builtCount, builtExchange, builtInsert, builtPop, builtRemove, builtReserve, builtResize,
    familyList } from "../../types/builtins/operations.js";
import { AggregateConstant, FilledConstant } from "../../core/storage/constant.js";
import type { Slot } from "../../core/storage/slot.js";
import type { Verified } from "../../core/bodies/verified.js";
import { domainUInt32 } from "../../names/declarations/standard.js";
import { NumericBits } from "../../platform/bits.js";
import { type borrow, Error, is, type mut, type uint32 } from "../../platform/core.js";
import { type Fault, faultBounds, faultOrder } from "../../types/domains/operators.js";
import { readPassing, type TypeId } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { Account } from "../state/account.js";
import { Discarding, Draining, Shrinking } from "../state/activity.js";
import { copyOf, isUnion, valueOf, zeroOf } from "../state/constants.js";
import { elementAt, give, owned, present, put, Spot, take, lentConstant, inputOf, resultOf } from "../state/location.js";
import type { Machine } from "../state/machine.js";
import type { Source } from "../state/source.js";
import { CellPlace, ConstantPlace, type Location, type ObjectId, ObjectMark, plainCell, placeOf, SlicePlace,
    Cell } from "../state/value.js";

// Whether the call is an operation of a list.
export function ofList(call: Call): boolean {
    const target = call.target;
    return is<BuiltInTarget>(target) && target.operation.family.same(familyList);
}

export function location(cell: Cell): Location {
    const place = placeOf(cell.value);
    if (place === null) throw new Error("Expected a loan");
    return place;
}

export function objectAt(machine: Machine, place: Location): ObjectId {
    const value = is<CellPlace>(place) ? machine.memory.read(place.object, place.position).value : null;
    if (!is<Id<ObjectMark>>(value)) throw new Error("Expected a list");
    return value;
}

// The number of elements of an array, a list or a slice.
export function countAt(machine: Machine, source: Source, place: Location): uint32 {
    if (is<SlicePlace>(place)) return place.count;
    if (!is<ConstantPlace>(place)) {
        const object = objectAt(machine, place);
        return machine.memory.count(object);
    }
    const constant = source.value(place.constant);
    if (is<FilledConstant>(constant)) return source.types().size(source.types().extent(constant.type)) ?? 0;
    if (!is<AggregateConstant>(constant)) throw new Error("Expected a constant list");
    if (!isUnion(source.types(), constant.type)) return constant.components.count;
    const payload = source.value(source.component(constant.components, 0));
    if (!is<AggregateConstant>(payload)) throw new Error("Expected a constant list");
    return payload.components.count;
}

// One operation of a list. It is complete afterwards, except if elements have to be released first.
class ListCall {
    private readonly code: borrow<Verified, code>;
    private readonly call: Call;
    private readonly operation: BuiltIn;
    private readonly element: TypeId;

    constructor(source: Source, code: Verified, call: Call) {
        const target = call.target;
        if (!is<BuiltInTarget>(target)) throw new Error("Expected an operation of a list");
        this.code = code;
        this.call = call;
        this.operation = target.operation;
        this.element = source.types().argument(target.type, 0);
    }

    // Null if the account does not have enough.
    private input(machine: mut<Machine>, source: Source, account: mut<Account>, position: uint32): Cell | null {
        const taken = inputOf(this.code, this.call, position);
        return take(machine, source, account, this.code, taken);
    }

    // What the first input refers to.
    private receiver(machine: mut<Machine>, source: Source, account: mut<Account>): Location | null {
        const taken = inputOf(this.code, this.call, 0);
        const cell = lentConstant(taken, readPassing) ?? take(machine, source, account, this.code, taken);
        return cell === null ? null : location(cell);
    }

    private number(machine: mut<Machine>, source: Source, account: mut<Account>, input: uint32): uint32 | null {
        const cell = this.input(machine, source, account, input);
        if (cell === null) return null;
        const value = cell.value;
        if (!is<Scalar>(value)) throw new Error("Expected a number");
        return value.bits.low;
    }

    private result(machine: mut<Machine>, cell: Cell): void {
        give(machine, resultOf(this.call), cell);
    }

    private add(machine: mut<Machine>, source: Source, account: mut<Account>, list: ObjectId): void {
        const value = this.input(machine, source, account, 1);
        if (value !== null && account.takeElements(1)) machine.memory.push(list, value);
    }

    // The elements of another list, or copies of those in a part.
    private append(machine: mut<Machine>, source: Source, account: mut<Account>, list: ObjectId): void {
        const room = this.number(machine, source, account, 1);
        const given = room === null ? null : this.input(machine, source, account, 2);
        if (given === null) return;
        const taken = this.operation.same(builtAppendOwned) ? given.value : null;
        const place = taken === null ? location(given) : null;
        let count: uint32 = 0;
        if (place !== null) count = countAt(machine, source, place);
        else if (is<Id<ObjectMark>>(taken)) count = machine.memory.count(taken);
        for (let position: uint32 = 0; position < count; position += 1) {
            if (!account.takeSteps(1) || !account.takeElements(1)) return;
            let cell: Cell | null = null;
            if (is<Id<ObjectMark>>(taken)) cell = machine.memory.read(taken, position);
            else if (place !== null) {
                const spot = elementAt(machine, source, place, position, this.element);
                cell = this.copied(machine, source, account, spot);
            }
            if (cell === null) return;
            machine.memory.push(list, cell);
        }
    }

    // The position was checked before.
    private insert(machine: mut<Machine>, source: Source, account: mut<Account>, list: ObjectId): void {
        const position = this.number(machine, source, account, 1);
        const value = this.input(machine, source, account, 2);
        if (position === null || value === null) return;
        const count = machine.memory.count(list);
        if (account.takeSteps(count - position) && account.takeElements(1)) machine.memory.insert(list, position, value);
    }

    // The last element, or `null`.
    private pop(machine: mut<Machine>, source: Source, list: ObjectId): void {
        const count = machine.memory.count(list);
        const slot = resultOf(this.call);
        if (count === 0) {
            const type = this.code.body.rows.slots.at(slot).type;
            const nothing = zeroOf(source.types(), type);
            if (nothing === null) throw new Error("Expected a type with null");
            give(machine, slot, nothing);
            return;
        }
        const cell = machine.memory.remove(list, count - 1);
        give(machine, slot, isUnion(source.types(), this.element) ? cell : new Cell(cell.value, this.element));
    }

    private remove(machine: mut<Machine>, source: Source, account: mut<Account>, list: ObjectId): Fault | null {
        const count = machine.memory.count(list);
        const position = this.number(machine, source, account, 1);
        if (position === null) return null;
        if (position >= count) return faultBounds;
        if (!account.takeSteps(count - position)) return null;
        const cell = machine.memory.remove(list, position);
        this.result(machine, cell);
        return null;
    }

    // A loan of a part. The end is checked first.
    private part(machine: mut<Machine>, source: Source, account: mut<Account>, place: Location): Fault | null {
        const count = countAt(machine, source, place);
        const written = this.call.inputs.count;
        const none: uint32 = 0;
        const start = written < 2 ? none : this.number(machine, source, account, 1);
        const end = written < 3 ? count : this.number(machine, source, account, 2);
        if (start === null || end === null) return null;
        if (end > count || (written === 2 && start > count)) return faultBounds;
        if (end < start) return faultOrder;
        const whole = is<SlicePlace>(place) ? place.whole : place;
        const first = is<SlicePlace>(place) ? place.start : none;
        this.result(machine, plainCell(new SlicePlace(whole, first + start, end - start)));
        return null;
    }

    // Two elements change places. Both positions are checked before.
    private exchange(machine: mut<Machine>, source: Source, account: mut<Account>, place: Location): Fault | null {
        const first = this.number(machine, source, account, 1);
        const second = this.number(machine, source, account, 2);
        if (first === null || second === null) return null;
        const count = countAt(machine, source, place);
        if (first >= count || second >= count) return faultBounds;
        // As much as one step more for the second element.
        if (!account.takeSteps(1)) return null;
        const left = owned(elementAt(machine, source, place, first, this.element));
        const right = owned(elementAt(machine, source, place, second, this.element));
        const before = machine.memory.read(left.object, left.position);
        const after = machine.memory.read(right.object, right.position);
        put(machine, account, left, after);
        put(machine, account, right, before);
        return null;
    }

    // The elements from `left` on are released, the last one first.
    private shrink(machine: mut<Machine>, list: ObjectId, left: uint32): void {
        const operation = machine.current;
        if (operation === null) throw new Error("No operation is open");
        machine.push(new Draining(null, new Shrinking(operation, list, this.element, left), null));
    }

    // One more copy of the value, or null.
    private copied(machine: mut<Machine>, source: Source, account: mut<Account>, spot: Spot): Cell | null {
        const known = present(machine, source, spot, this.element);
        if (known !== null) return copyOf(machine.memory, account, known);
        const place = spot.location;
        if (!is<ConstantPlace>(place)) throw new Error("Expected a constant");
        const made = valueOf(source, machine.memory, account, place.constant);
        return made === null || spot.arm === null ? made : new Cell(made.value, spot.arm);
    }

    // False if the operation goes on with releases.
    private resize(machine: mut<Machine>, source: Source, account: mut<Account>, list: ObjectId): boolean {
        const count = this.number(machine, source, account, 1);
        if (count === null) return true;
        if (count < machine.memory.count(list)) {
            this.shrink(machine, list, count);
            return false;
        }
        const taken = inputOf(this.code, this.call, 2);
        const loan = is<Id<Slot>>(taken) ? take(machine, source, account, this.code, taken) : plainCell(new ConstantPlace(taken));
        if (loan === null) return true;
        const spot = new Spot(location(loan), loan.arm);
        while (machine.memory.count(list) < count) {
            if (!account.takeSteps(1) || !account.takeElements(1)) return true;
            const cell = this.copied(machine, source, account, spot);
            if (cell === null) return true;
            machine.memory.push(list, cell);
        }
        return true;
    }

    run(machine: mut<Machine>, source: Source, account: mut<Account>): Fault | null {
        const operation = this.operation;
        const place = this.receiver(machine, source, account);
        if (place === null) return null;
        if (operation.effect.lends) {
            const fault = this.part(machine, source, account, place);
            if (fault === null) machine.advance(source);
            return fault;
        }
        if (operation.same(builtExchange)) {
            const fault = this.exchange(machine, source, account, place);
            if (fault === null) machine.advance(source);
            return fault;
        }
        if (operation.same(builtCount)) {
            const count = countAt(machine, source, place);
            this.result(machine, plainCell(Scalar.number(domainUInt32, new NumericBits(0, count))));
            machine.advance(source);
            return null;
        }
        const list = objectAt(machine, place);
        let fault: Fault | null = null;
        if (operation.same(builtAdd)) this.add(machine, source, account, list);
        else if (appends(operation)) this.append(machine, source, account, list);
        else if (operation.same(builtInsert)) this.insert(machine, source, account, list);
        else if (operation.same(builtPop)) this.pop(machine, source, list);
        else if (operation.same(builtRemove)) fault = this.remove(machine, source, account, list);
        else if (operation.same(builtClear)) {
            this.shrink(machine, list, 0);
            return null;
        } else if (operation.same(builtResize)) {
            if (!this.resize(machine, source, account, list)) return null;
        } else if (!operation.same(builtReserve)) throw new Error("Unknown operation of a list");
        if (fault === null) machine.advance(source);
        return fault;
    }
}

export function change(machine: mut<Machine>, source: Source, account: mut<Account>, code: Verified, call: Call): Fault | null {
    return new ListCall(source, code, call).run(machine, source, account);
}

// Releases one more element. False if there is none.
export function shrink(machine: mut<Machine>, account: mut<Account>, shrinking: Shrinking): boolean {
    const count = machine.memory.count(shrinking.list);
    if (count <= shrinking.left) return false;
    if (!account.takeSteps(1)) return true;
    const last = count - 1;
    if (machine.memory.read(shrinking.list, last).value === null) machine.memory.remove(shrinking.list, last);
    else machine.push(new Discarding(new CellPlace(shrinking.list, last), shrinking.type, 0));
    return true;
}
