import { Id } from "../base/id.js";
import { type BuiltIn, builtError, BuiltInTarget, type Call, SlotTarget, ValueTarget } from "../core/call.js";
import { CallableConstant } from "../core/constant.js";
import { ordinaryForm } from "../core/function.js";
import type { ClosureId, ClosureKey, ExternalId, ExternalKey, InstanceId, InstanceKey } from "../core/key.js";
import { ScopeMark } from "../core/marks.js";
import type { Slot } from "../core/slot.js";
import type { Verified } from "../core/verified.js";
import { Cursor } from "../core/walk.js";
import { Error, is, type mut, type uint32 } from "../platform/core.js";
import { faultThrow } from "../types/operators.js";
import type { Account } from "./account.js";
import { Calling, Hooked, InScope, Requested, Steps } from "./activity.js";
import { type CodeId, codeOf, requestCode } from "./frame.js";
import { give, owned, slotCell, Spot, take } from "./location.js";
import type { Machine } from "./machine.js";
import { NeededInstance, Prohibited } from "./outcome.js";
import type { Source } from "./source.js";
import { type Cell, CellPlace, emptyCell, ErrorValue, FunctionValue, type ObjectId, plainCell, ShownValue,
    type Value } from "./value.js";

type Target = InstanceId | ClosureId | ExternalId | BuiltIn;

// What a loan refers to, or the value itself.
function behind(machine: Machine, value: Value | null): Value | null {
    return is<CellPlace>(value) ? machine.memory.read(value.object, value.position).value : value;
}

function shown(machine: Machine, code: Verified, call: Call): ShownValue {
    const receiver = code.body.rows.taken.at(code.body.rows.pool.at(call.inputs, 0));
    if (!is<Id<Slot>>(receiver)) throw new Error("A constant has no interface");
    const value = behind(machine, slotCell(machine, code, receiver).value);
    if (!is<ShownValue>(value)) throw new Error("Expected an interface value");
    return value;
}

function functionOf(machine: Machine, source: Source, code: Verified, target: ValueTarget): FunctionValue {
    const callee = target.callee;
    if (is<Id<Slot>>(callee)) {
        const value = behind(machine, slotCell(machine, code, callee).value);
        if (!is<FunctionValue>(value)) throw new Error("Expected a function");
        return value;
    }
    const constant = source.value(callee);
    if (!is<CallableConstant>(constant)) throw new Error("Expected a function");
    return new FunctionValue(constant.target, null);
}

// The function that the call reaches with the values of this moment.
function targetOf(machine: Machine, source: Source, code: Verified, call: Call): Target {
    const target = call.target;
    if (is<Id<InstanceKey>>(target)) return target;
    if (is<Id<ExternalKey>>(target)) return target;
    if (is<BuiltInTarget>(target)) return target.operation;
    if (is<ValueTarget>(target)) return functionOf(machine, source, code, target).target;
    if (!is<SlotTarget>(target)) throw new Error("A closed body has no open target");
    return source.target(source.delivery(shown(machine, code, call).delivery), target.position);
}

export function neededByCall(machine: Machine, source: Source, code: Verified, call: Call): NeededInstance | null {
    const target = targetOf(machine, source, code, call);
    return is<Id<InstanceKey>>(target) && !source.ready(target) ? new NeededInstance(target) : null;
}

// Only ordinary functions of the program and the creation of an error may run.
function permitted(source: Source, target: Target): boolean {
    if (is<Id<ExternalKey>>(target)) return false;
    if (is<Id<InstanceKey>>(target)) return source.instance(target).form.same(ordinaryForm);
    if (is<Id<ClosureKey>>(target)) return source.closure(target).form.same(ordinaryForm);
    return target.same(builtError);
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
    machine.push(new InScope(new Id<ScopeMark>(0), root));
    machine.push(new Steps(new Cursor(root, 0)));
}

export function request(machine: mut<Machine>, source: Source, account: mut<Account>): void {
    const slots = open(machine, source, account, requestCode);
    if (slots === null) return;
    machine.push(new Requested());
    begin(machine, source, requestCode, slots, null);
}

// The loan of the value goes into the only input of the hook.
export function hook(machine: mut<Machine>, source: Source, account: mut<Account>, id: InstanceId, value: CellPlace): void {
    const slots = open(machine, source, account, id);
    if (slots === null) return;
    const body = codeOf(source, id).body.inputs;
    machine.memory.write(slots, codeOf(source, id).body.rows.pool.at(body, 0).position, plainCell(value));
    machine.push(new Hooked());
    begin(machine, source, id, slots, null);
}

// What the function behind an interface gets as its first input: a loan, or the value if it takes that.
function receiver(machine: mut<Machine>, value: ShownValue, takes: boolean): Cell {
    if (!takes) return plainCell(value.inside);
    if (!value.owner) throw new Error("The interface value does not own its object");
    const place = owned(new Spot(value.inside, null));
    const cell = machine.memory.read(place.object, place.position);
    machine.memory.write(place.object, place.position, emptyCell);
    return cell;
}

function enter(machine: mut<Machine>, source: Source, account: mut<Account>, call: Call, id: InstanceId | ClosureId): void {
    const slots = open(machine, source, account, id);
    if (slots === null) return;
    const from = codeOf(source, machine.frame().code);
    const target = call.target;
    const environment = is<ValueTarget>(target) ? functionOf(machine, source, from, target).environment : null;
    const seen = is<SlotTarget>(target) ? shown(machine, from, call) : null;
    for (let position: uint32 = 0; position < call.inputs.count; position += 1) {
        const taken = from.body.rows.taken.at(from.body.rows.pool.at(call.inputs, position));
        const into = codeOf(source, id).body.rows.pool.at(codeOf(source, id).body.inputs, position);
        const cell = take(machine, source, account, from, taken);
        if (cell === null) return;
        if (seen === null || position !== 0) machine.memory.write(slots, into.position, cell);
        else {
            const takes = codeOf(source, id).body.rows.slots.at(into).content.owned();
            const first = receiver(machine, seen, takes);
            machine.memory.write(slots, into.position, first);
        }
    }
    machine.push(new Calling(call.result));
    begin(machine, source, id, slots, environment);
}

// The message of the error is taken like any input. Nothing can read it yet.
function createError(machine: mut<Machine>, source: Source, account: mut<Account>, code: Verified, call: Call): void {
    for (let position: uint32 = 0; position < call.inputs.count; position += 1) {
        const taken = code.body.rows.taken.at(code.body.rows.pool.at(call.inputs, position));
        if (take(machine, source, account, code, taken) === null) return;
    }
    if (call.result !== null) give(machine, call.result, plainCell(new ErrorValue(faultThrow, null)));
}

// Enters the body. The operation is complete when that ends, or here for an error that is created.
export function call(machine: mut<Machine>, source: Source, account: mut<Account>, code: Verified,
    operation: Call): Prohibited | null {
    const target = targetOf(machine, source, code, operation);
    if (!permitted(source, target)) return new Prohibited(machine.keepTrail(source));
    if (is<Id<InstanceKey>>(target)) enter(machine, source, account, operation, target);
    else if (is<Id<ClosureKey>>(target)) enter(machine, source, account, operation, target);
    else {
        createError(machine, source, account, code, operation);
        machine.advance(source);
    }
    return null;
}

// What the running body returned. A body without a result gives an empty cell.
export function resultCell(machine: Machine, source: Source): Cell {
    const code = codeOf(source, machine.frame().code);
    const slot = code.body.result;
    if (slot === null) return emptyCell;
    const cell = slotCell(machine, code, slot);
    if (cell.value === null) throw new Error("The body has not written its result");
    return cell;
}

// The last body ends, and its frame is given back.
export function close(machine: mut<Machine>, account: mut<Account>): void {
    machine.leave();
    account.leave();
}
