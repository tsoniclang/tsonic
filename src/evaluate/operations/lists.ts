import { Id } from "../../base/identity/id.js";
import type { Call } from "../../core/operations/call.js";
import { Append, AppendOwned, Clear, Insert, Len, ListAction, type ListActionKind, Part, Pop, Push, Remove, Reserve, Resize, SliceAction,
    Swap } from "../../core/operations/machine.js";
import type { InstanceId } from "../../core/storage/key.js";
import { appends, type BuiltIn, builtAdd, builtAppendOwned, builtClear, builtCount, builtExchange, builtInsert, builtPop, builtRemove, builtReserve, builtResize } from "../../types/builtins/operations.js";
import { AggregateConstant, FilledConstant } from "../../core/storage/constant.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Verified } from "../../core/bodies/verified.js";
import { Shorten } from "../../core/bodies/release.js";
import { domainUInt32 } from "../../names/declarations/standard.js";
import { NumericBits } from "../../platform/bits.js";
import { type borrow, Error, is, type mut, type uint32 } from "../../platform/core.js";
import { type Fault, faultBounds, faultOrder } from "../../types/domains/operators.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { Account } from "../state/account.js";
import { Discarding, Growth, Shrinking } from "../state/activity.js";
import { isUnion, zeroOf } from "../state/constants.js";
import { type Instruction, copyAt, elementAt, give, owned, put, Spot, take, takeFlat, takeLoan, inputOf, resultOf } from "../state/location.js";
import type { Machine } from "../state/machine.js";
import type { Source } from "../state/source.js";
import { CellPlace, ConstantPlace, type Location, type ObjectId, ObjectMark, plainCell, placeOf, SlicePlace,
    Cell, emptyCell } from "../state/value.js";

// Each receiver here has a loan mode in the checked signature, including a borrowed list constant.
export function location(cell: Cell): Location {
    const place = placeOf(cell.value);
    if (place === null) throw new Error("Expected a loan");
    return place;
}

// A growing collection lives in an object. Slices and constants are read separately by countAt.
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
    // An arm step selects the payload before this access. A constant with a count is a filled array or an aggregate of elements.
    const constant = source.value(place.constant);
    if (is<FilledConstant>(constant)) return source.types().size(source.types().extent(constant.type)) ?? 0;
    if (!is<AggregateConstant>(constant)) throw new Error("Expected a constant list");
    return constant.components.count;
}

// Normalize the remaining member producer at its boundary.
export function memberAction(operation: BuiltIn): ListAction | SliceAction {
    if (operation.effect.lends) return new SliceAction(new Part());
    if (operation.same(builtExchange)) return new ListAction(new Swap(), null);
    if (operation.same(builtCount)) return new ListAction(new Len(), null);
    if (operation.same(builtAdd)) return new ListAction(new Push(), null);
    if (operation.same(builtAppendOwned)) return new ListAction(new AppendOwned(), null);
    if (appends(operation)) return new ListAction(new Append(), null);
    if (operation.same(builtInsert)) return new ListAction(new Insert(), null);
    if (operation.same(builtPop)) return new ListAction(new Pop(), null);
    if (operation.same(builtRemove)) return new ListAction(new Remove(), null);
    if (operation.same(builtClear)) return new ListAction(new Clear(), null);
    if (operation.same(builtResize)) return new ListAction(new Resize(), null);
    if (operation.same(builtReserve)) return new ListAction(new Reserve(), null);
    throw new Error("Unknown operation of a list");
}

// One operation of a list. It is complete afterwards, except if elements have to be released first.
export class ListCall {
    private readonly id: OperationId;
    private readonly code: borrow<Verified, site>;
    private readonly call: Call;
    private readonly operation: ListActionKind | SliceAction;
    private readonly clone: InstanceId | null;
    private readonly element: TypeId;

    constructor(source: Source, site: Instruction, target: ListAction | SliceAction) {
        this.id = site.id;
        this.code = site.code;
        this.call = site.call;
        this.operation = is<ListAction>(target) ? target.action : target;
        this.clone = is<ListAction>(target) ? target.clone : null;
        this.element = source.types().argument(site.type, 0);
    }

    // Null if the account does not have enough.
    private input(machine: mut<Machine>, source: Source, account: mut<Account>, position: uint32): Cell | null {
        const taken = inputOf(this.code, this.call, position);
        return take(machine, source, account, this.code, taken);
    }

    private number(machine: mut<Machine>, source: Source, input: uint32): uint32 {
        // List indices, lengths and spare counts have the type uint32.
        const value = takeFlat(machine, source, this.code, inputOf(this.code, this.call, input));
        if (!is<Scalar>(value)) throw new Error("Expected a number");
        return value.bits.word3;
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
        // The extra room is a hint for allocation. Its argument is consumed before the source.
        this.number(machine, source, 1);
        const given = this.input(machine, source, account, 2);
        if (given === null) return;
        const taken = is<AppendOwned>(this.operation) ? given.value : null;
        const place = taken === null ? location(given) : null;
        let count: uint32 = 0;
        if (place !== null) count = countAt(machine, source, place);
        else if (is<Id<ObjectMark>>(taken)) count = machine.memory.count(taken);
        for (let position: uint32 = 0; position < count; position += 1) {
            if (!account.takeSteps(1) || !account.takeElements(1)) return;
            let cell: Cell | null = null;
            if (is<Id<ObjectMark>>(taken)) {
                cell = machine.memory.read(taken, position);
                machine.memory.write(taken, position, emptyCell);
            }
            else if (place !== null) {
                const spot = elementAt(machine, source, place, position, this.element);
                cell = copyAt(machine, source, account, spot, this.element);
            }
            if (cell === null) return;
            machine.memory.push(list, cell);
        }
    }

    // The position was checked before.
    private insert(machine: mut<Machine>, source: Source, account: mut<Account>, list: ObjectId): void {
        const position = this.number(machine, source, 1);
        const value = this.input(machine, source, account, 2);
        if (value === null) return;
        const count = machine.memory.count(list);
        if (account.takeSteps(count - position) && account.takeElements(1)) machine.memory.insert(list, position, value);
    }

    // The last element, or `null`.
    private pop(machine: mut<Machine>, source: Source, list: ObjectId): void {
        const count = machine.memory.count(list);
        const slot = resultOf(this.call);
        if (count === 0) {
            const type = this.code.body.rows.slots.at(slot).type;
            // The result of pop always includes null, also for a union element.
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
        const position = this.number(machine, source, 1);
        if (position >= count) return faultBounds;
        if (!account.takeSteps(count - position)) return null;
        const cell = machine.memory.remove(list, position);
        this.result(machine, cell);
        return null;
    }

    // A reversed explicit interval takes precedence over an end outside the source.
    private part(machine: mut<Machine>, source: Source, place: Location): Fault | null {
        const count = countAt(machine, source, place);
        const written = this.call.inputs.count;
        const none: uint32 = 0;
        const start = written < 2 ? none : this.number(machine, source, 1);
        const end = written < 3 ? count : this.number(machine, source, 2);
        if (written === 3) {
            if (start > end) return faultOrder;
            if (end > count) return faultBounds;
        } else if (start > count) return faultBounds;
        const whole = is<SlicePlace>(place) ? place.whole : place;
        const first = is<SlicePlace>(place) ? place.start : none;
        this.result(machine, plainCell(new SlicePlace(whole, first + start, end - start)));
        return null;
    }

    // Two elements change places. Both positions are checked before.
    private exchange(machine: mut<Machine>, source: Source, account: mut<Account>, place: Location): Fault | null {
        const first = this.number(machine, source, 1);
        const second = this.number(machine, source, 2);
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
        // Detachment moves existing indices. The release loop charges each element once.
        const suffix = machine.memory.detach(list, left);
        machine.depart(this.code, new Shorten(this.id), new Shrinking(this.id, suffix, this.element, 0), null);
    }

    // Return the next clone call for growth or false for a suspended release.
    private resize(machine: mut<Machine>, source: Source, account: mut<Account>, list: ObjectId): boolean | Growth {
        const count = this.number(machine, source, 1);
        const loan = takeLoan(machine, this.code, inputOf(this.code, this.call, 2));
        if (count < machine.memory.count(list)) {
            this.shrink(machine, list, count);
            return false;
        }
        if (count === machine.memory.count(list)) return true;
        if (this.clone !== null) return new Growth(list, count, loan, this.clone);
        const spot = new Spot(location(loan), loan.arm);
        while (machine.memory.count(list) < count) {
            if (!account.takeSteps(1) || !account.takeElements(1)) return true;
            const cell = copyAt(machine, source, account, spot, this.element);
            if (cell === null) return true;
            machine.memory.push(list, cell);
        }
        return true;
    }

    run(machine: mut<Machine>, source: Source, account: mut<Account>): Fault | Growth | null {
        const operation = this.operation;
        const place = location(takeLoan(machine, this.code, inputOf(this.code, this.call, 0)));
        if (is<SliceAction>(operation)) {
            const fault = this.part(machine, source, place);
            if (fault === null) machine.advance(source);
            return fault;
        }
        if (is<Swap>(operation)) {
            const fault = this.exchange(machine, source, account, place);
            if (fault === null) machine.advance(source);
            return fault;
        }
        if (is<Len>(operation)) {
            const count = countAt(machine, source, place);
            this.result(machine, plainCell(Scalar.number(domainUInt32, new NumericBits(0, 0, 0, count))));
            machine.advance(source);
            return null;
        }
        const list = objectAt(machine, place);
        let fault: Fault | null = null;
        if (is<Push>(operation)) this.add(machine, source, account, list);
        else if (is<Append>(operation) || is<AppendOwned>(operation)) this.append(machine, source, account, list);
        else if (is<Insert>(operation)) this.insert(machine, source, account, list);
        else if (is<Pop>(operation)) this.pop(machine, source, list);
        else if (is<Remove>(operation)) fault = this.remove(machine, source, account, list);
        else if (is<Clear>(operation)) {
            this.shrink(machine, list, 0);
            return null;
        } else if (is<Resize>(operation)) {
            const resized = this.resize(machine, source, account, list);
            if (is<Growth>(resized)) return resized;
            if (!resized) return null;
        } else {
            // Reserve evaluates its count, but the interpreter charges only for live elements.
            if (!is<Reserve>(operation)) throw new Error("Unknown operation of a list");
            this.number(machine, source, 1);
        }
        if (fault === null) machine.advance(source);
        return fault;
    }
}

// Releases one more element. False if there is none.
export function shrink(machine: mut<Machine>, account: mut<Account>, shrinking: Shrinking): boolean {
    const count = machine.memory.count(shrinking.list);
    if (count <= shrinking.left) return false;
    const last = count - 1;
    // An empty position is a gap or the cell of an element already charged.
    if (machine.memory.gap(shrinking.list, last)) machine.memory.remove(shrinking.list, last);
    else if (account.takeSteps(1)) machine.push(new Discarding(new CellPlace(shrinking.list, last), shrinking.type, 0));
    return true;
}
