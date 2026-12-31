import { Id } from "../../base/identity/id.js";
import { cloneOf, MachineTarget, ErrorAction, errorMessage, errorNativeError } from "../../core/operations/machine.js";
import { type Call, EvaluationTarget, SlotTarget, ValueTarget } from "../../core/operations/call.js";
import { CallableConstant, type ConstantId } from "../../core/storage/constant.js";
import type { BodyForm } from "../../core/bodies/function.js";
import type { ClosureId, ExternalId, ExternalKey, InstanceId, InstanceKey } from "../../core/storage/key.js";
import { rootScope } from "../../core/storage/marks.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import type { Verified } from "../../core/bodies/verified.js";
import { EnterBody } from "../../core/bodies/release.js";
import { Error, is, type mut, type uint32 } from "../../platform/core.js";
import { faultThrow } from "../../types/domains/operators.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Account } from "../state/account.js";
import { Calling, type Growth, Hooked, Requested } from "../state/activity.js";
import { type CodeId, codeOf, requestCode } from "../state/frame.js";
import { give, inputOf, lentConstant, owned, slotCell, Spot, take, takeFlat, takeLoan } from "../state/location.js";
import { describe, referenced } from "../operations/describe.js";
import type { Machine } from "../state/machine.js";
import { NeededInstance, Prohibited } from "../state/outcome.js";
import type { Source } from "../state/source.js";
import {
    type Cell,
    CellPlace,
    ConstantPlace,
    emptyCell,
    ErrorValue,
    FunctionValue,
    type ObjectId,
    plainCell,
    ShownValue,
    TextValue,
    type Value,
} from "../state/value.js";

type Target = InstanceId | ClosureId | ExternalId;

// What a loan refers to, or the value itself.
function behind(machine: Machine, value: Value | null): Value | null {
    return is<CellPlace>(value) ? machine.memory.read(value.object, value.position).value : value;
}

function shown(machine: Machine, code: Verified, call: Call): ShownValue {
    const receiver = code.body.rows.taken.at(code.body.rows.pool.at(call.inputs, 0));
    if (!is<Id<Slot>>(receiver)) {
        throw new Error("A constant has no interface");
    }
    const value = behind(machine, slotCell(machine, code, receiver).value);
    if (!is<ShownValue>(value)) {
        throw new Error("Expected an interface value");
    }
    return value;
}

function declared(source: Source, id: ConstantId): FunctionValue {
    const constant = source.value(id);
    if (!is<CallableConstant>(constant)) {
        throw new Error("Expected a function");
    }
    return new FunctionValue(constant.target, null);
}

function functionOf(machine: Machine, source: Source, code: Verified, target: ValueTarget): FunctionValue {
    const callee = target.callee;
    if (!is<Id<Slot>>(callee)) {
        return declared(source, callee);
    }
    const held = behind(machine, slotCell(machine, code, callee).value);
    if (is<FunctionValue>(held)) {
        return held;
    }
    // A verified function slot can otherwise only point at a lent declared function.
    if (!is<ConstantPlace>(held)) {
        throw new Error("Expected a function");
    }
    return declared(source, held.constant);
}

// The function that the call reaches with the values of this moment.
function targetOf(machine: Machine, source: Source, code: Verified, call: Call): Target {
    const target = call.target;
    if (is<Id<InstanceKey>>(target)) {
        return target;
    }
    if (is<Id<ExternalKey>>(target) || is<ValueTarget>(target)) {
        const callee = is<ValueTarget>(target) ? functionOf(machine, source, code, target).target : target;
        return is<Id<ExternalKey>>(callee) ? (source.comptimeBody(callee) ?? callee) : callee;
    }
    if (!is<SlotTarget>(target)) {
        throw new Error("A closed body has no open target");
    }
    return source.target(source.delivery(shown(machine, code, call).delivery), target.position);
}

export function neededByCall(machine: Machine, source: Source, code: Verified, call: Call): NeededInstance | null {
    if (is<EvaluationTarget>(call.target)) {
        return null;
    }
    if (is<MachineTarget>(call.target)) {
        const clone = cloneOf(call.target.operation);
        return clone !== null && !source.ready(clone) ? new NeededInstance(clone) : null;
    }
    const target = targetOf(machine, source, code, call);
    return is<Id<InstanceKey>>(target) && !source.ready(target) ? new NeededInstance(target) : null;
}

// A constructor has a receiver but, like an ordinary function, it
// completes in this machine. A task or a sequence needs a runtime.
function immediate(form: BodyForm): boolean {
    return !form.waits && !form.yields;
}

function permitted(source: Source, target: InstanceId | ClosureId): boolean {
    if (is<Id<InstanceKey>>(target)) {
        return immediate(source.instance(target).form);
    }
    return immediate(source.closure(target).form);
}

// The slots of a new body, or null if the account does not have enough.
function open(machine: mut<Machine>, source: Source, account: mut<Account>, id: CodeId): ObjectId | null {
    const count = codeOf(source, id).body.rows.slots.count();
    return account.enter(count) ? machine.memory.make(count) : null;
}

// The inputs are in the slots. The body begins with its root scope.
function begin(machine: mut<Machine>, source: Source, id: CodeId, slots: ObjectId, environment: ObjectId | null): void {
    machine.enter(source, id, slots, environment);
    const root = codeOf(source, id).body.root;
    machine.open(rootScope(), root);
    machine.depart(codeOf(source, id), new EnterBody(), null, null);
}

export function request(machine: mut<Machine>, source: Source, account: mut<Account>): void {
    const slots = open(machine, source, account, requestCode);
    if (slots === null) {
        return;
    }
    machine.push(new Requested());
    begin(machine, source, requestCode, slots, null);
}

// The loan of the value goes into the only input of the hook.
export function hook(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    id: InstanceId,
    value: CellPlace,
): void {
    const slots = open(machine, source, account, id);
    if (slots === null) {
        return;
    }
    const destination: CodeId = id;
    const callee = codeOf(source, destination);
    machine.memory.write(slots, callee.body.rows.pool.at(callee.body.inputs, 0).position, plainCell(value));
    machine.push(new Hooked());
    begin(machine, source, id, slots, null);
}

// What the function behind an interface gets as its first input: a loan, or the value if it takes that.
function receiver(machine: mut<Machine>, value: ShownValue, takes: boolean): Cell {
    if (!takes) {
        return plainCell(value.inside);
    }
    if (!value.owner) {
        throw new Error("The interface value does not own its object");
    }
    const place = owned(new Spot(value.inside, null));
    return machine.memory.read(place.object, place.position);
}

function enter(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    call: Call,
    id: InstanceId | ClosureId,
): void {
    const slots = open(machine, source, account, id);
    if (slots === null) {
        return;
    }
    const from = codeOf(source, machine.frame().code);
    const target = call.target;
    const environment = is<ValueTarget>(target) ? functionOf(machine, source, from, target).environment : null;
    const seen = is<SlotTarget>(target) ? shown(machine, from, call) : null;
    const destination: CodeId = id;
    const callee = codeOf(source, destination);
    for (let position: uint32 = 0; position < call.inputs.count; position += 1) {
        const taken = from.body.rows.taken.at(from.body.rows.pool.at(call.inputs, position));
        const into = callee.body.rows.pool.at(callee.body.inputs, position);
        const content = callee.body.rows.slots.at(into).content;
        // Taking an owned constant with parts can exhaust the allocation allowance.
        const cell = lentConstant(taken, content) ?? take(machine, source, account, from, taken);
        if (cell === null) {
            // The reservation is not yet on the machine's stack.
            account.leave();
            return;
        }
        if (seen === null || position !== 0) {
            machine.memory.write(slots, into.position, cell);
        } else {
            const first = receiver(machine, seen, content.owned());
            machine.memory.write(slots, into.position, first);
        }
    }
    machine.push(new Calling(call.result, null));
    begin(machine, source, id, slots, environment);
}

// Each return commits one clone. Failure uses the caller's original Resize edge.
export function grow(machine: mut<Machine>, source: Source, account: mut<Account>, growth: Growth): void {
    if (!account.takeSteps(1) || !account.takeElements(1)) {
        return;
    }
    const id: CodeId = growth.clone;
    const slots = open(machine, source, account, id);
    if (slots === null) {
        return;
    }
    const callee = codeOf(source, id);
    machine.memory.write(slots, callee.body.rows.pool.at(callee.body.inputs, 0).position, growth.fill);
    machine.push(new Calling(null, growth));
    begin(machine, source, id, slots, null);
}

function created(machine: mut<Machine>, source: Source, code: Verified, operation: Call): Cell {
    const text = takeFlat(machine, source, code, inputOf(code, operation, 0));
    if (!is<TextValue>(text)) {
        throw new Error("Expected a text");
    }
    return plainCell(new ErrorValue(faultThrow, text.text, null));
}

// The text of an error.
function told(machine: Machine, code: Verified, operation: Call): Cell {
    const receiver = code.body.rows.taken.at(code.body.rows.pool.at(operation.inputs, 0));
    if (!is<Id<Slot>>(receiver)) {
        throw new Error("An error is no constant");
    }
    const value = behind(machine, slotCell(machine, code, receiver).value);
    if (!is<ErrorValue>(value)) {
        throw new Error("Expected an error");
    }
    return plainCell(new TextValue(value.text));
}

function complete(machine: mut<Machine>, source: Source, operation: Call, cell: Cell): void {
    if (operation.result !== null) {
        give(machine, operation.result, cell);
    }
    machine.advance(source);
}

// The reference belongs to this evaluation. It cannot be a constant of the program.
function asked(machine: mut<Machine>, code: Verified, operation: Call): TypeId {
    const cell = takeLoan(machine, code, inputOf(code, operation, 0));
    return referenced(machine, behind(machine, cell.value));
}

// Enters the body. The operation is complete when that ends, or here for an error that is created and for the node of a type. No other
// function without a body runs while the program is compiled.
export function call(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    code: Verified,
    operation: Call,
): Prohibited | null {
    if (is<EvaluationTarget>(operation.target)) {
        return new Prohibited(machine.keepTrail(source), true, null);
    }
    if (is<MachineTarget>(operation.target)) {
        const action = operation.target.operation;
        if (!is<ErrorAction>(action) || errorNativeError.same(action.action)) {
            return new Prohibited(machine.keepTrail(source), false, null);
        }
        const error = errorMessage.same(action.action)
            ? told(machine, code, operation)
            : created(machine, source, code, operation);
        complete(machine, source, operation, error);
        return null;
    }
    const target = targetOf(machine, source, code, operation);
    if (is<Id<ExternalKey>>(target)) {
        const row = source.descriptions().callOf(target.position);
        if (row === null) {
            return new Prohibited(machine.keepTrail(source), false, null);
        }
        const subject = row.subject ?? asked(machine, code, operation);
        const node = describe(machine, source, account, row.result, subject);
        if (node !== null) {
            complete(machine, source, operation, node);
        }
        return null;
    }
    if (!permitted(source, target)) {
        return new Prohibited(machine.keepTrail(source), false, null);
    }
    enter(machine, source, account, operation, target);
    return null;
}

// What the running body returned in this slot. Without a slot the cell is empty.
export function resultCell(machine: Machine, source: Source, slot: SlotId | null): Cell {
    const code = codeOf(source, machine.frame().code);
    if (slot === null) {
        return emptyCell;
    }
    const cell = slotCell(machine, code, slot);
    if (cell.value === null) {
        throw new Error("The body has not written its result");
    }
    return cell;
}

// The last body ends, and its frame is given back.
export function close(machine: mut<Machine>, account: mut<Account>): void {
    machine.leave();
    account.leave();
}
