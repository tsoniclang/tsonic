import { Id } from "../../base/identity/id.js";
import { BuiltInTarget, type Call, EvaluationTarget, SlotTarget, ValueTarget } from "../../core/operations/call.js";
import { type BuiltIn, builtError, builtErrorText } from "../../types/builtins/operations.js";
import { CallableConstant } from "../../core/storage/constant.js";
import { ordinaryForm } from "../../core/bodies/function.js";
import type { ClosureId, ClosureKey, ExternalId, ExternalKey, InstanceId, InstanceKey } from "../../core/storage/key.js";
import { rootScope } from "../../core/storage/marks.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import type { Verified } from "../../core/bodies/verified.js";
import { Error, is, type mut, type uint32 } from "../../platform/core.js";
import { faultThrow } from "../../types/domains/operators.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Account } from "../state/account.js";
import { Calling, Hooked, Requested } from "../state/activity.js";
import { type CodeId, codeOf, requestCode } from "../state/frame.js";
import { give, inputOf, lentConstant, owned, slotCell, Spot, take } from "../state/location.js";
import { describe, referenced } from "../operations/describe.js";
import type { Machine } from "../state/machine.js";
import { NeededInstance, Prohibited } from "../state/outcome.js";
import type { Source } from "../state/source.js";
import { type Cell, CellPlace, ConstantPlace, emptyCell, ErrorValue, FunctionValue, type ObjectId, plainCell, ShownValue, TextValue,
    type Value } from "../state/value.js";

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
    const held = is<Id<Slot>>(callee) ? behind(machine, slotCell(machine, code, callee).value) : null;
    if (is<FunctionValue>(held)) return held;
    // A declared function that is lent stays a constant.
    const id = is<Id<Slot>>(callee) ? is<ConstantPlace>(held) ? held.constant : null : callee;
    if (id === null) throw new Error("Expected a function");
    const constant = source.value(id);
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
    if (is<EvaluationTarget>(call.target)) return null;
    const target = targetOf(machine, source, code, call);
    return is<Id<InstanceKey>>(target) && !source.ready(target) ? new NeededInstance(target) : null;
}

// Only ordinary functions of the program and the creation of an error may run.
function permitted(source: Source, target: InstanceId | ClosureId | BuiltIn): boolean {
    if (is<Id<InstanceKey>>(target)) return source.instance(target).form.same(ordinaryForm);
    if (is<Id<ClosureKey>>(target)) return source.closure(target).form.same(ordinaryForm);
    return target.same(builtError) || target.same(builtErrorText);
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
}

export function request(machine: mut<Machine>, source: Source, account: mut<Account>): void {
    const slots = open(machine, source, account, requestCode);
    if (slots === null) return;
    machine.push(new Requested());
    begin(machine, source, requestCode, slots, null);
}

// The loan of the value goes into the only input of the hook.
export function hook(machine: mut<Machine>, source: Source, account: mut<Account>, id: InstanceId,
    value: CellPlace): void {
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
    return machine.memory.read(place.object, place.position);
}

function enter(machine: mut<Machine>, source: Source, account: mut<Account>, call: Call,
    id: InstanceId | ClosureId): void {
    const slots = open(machine, source, account, id);
    if (slots === null) return;
    const from = codeOf(source, machine.frame().code);
    const target = call.target;
    const environment = is<ValueTarget>(target) ? functionOf(machine, source, from, target).environment : null;
    const seen = is<SlotTarget>(target) ? shown(machine, from, call) : null;
    for (let position: uint32 = 0; position < call.inputs.count; position += 1) {
        const taken = from.body.rows.taken.at(from.body.rows.pool.at(call.inputs, position));
        const into = codeOf(source, id).body.rows.pool.at(codeOf(source, id).body.inputs, position);
        const content = codeOf(source, id).body.rows.slots.at(into).content;
        const cell = lentConstant(taken, content) ?? take(machine, source, account, from, taken);
        if (cell === null) return;
        if (seen === null || position !== 0) machine.memory.write(slots, into.position, cell);
        else {
            const first = receiver(machine, seen, content.owned());
            machine.memory.write(slots, into.position, first);
        }
    }
    machine.push(new Calling(call.result));
    begin(machine, source, id, slots, environment);
}

// A new error with its text. Null if the account does not have enough.
function created(machine: mut<Machine>, source: Source, account: mut<Account>, code: Verified, operation: Call): Cell | null {
    const taken = code.body.rows.taken.at(code.body.rows.pool.at(operation.inputs, 0));
    const cell = take(machine, source, account, code, taken);
    if (cell === null) return null;
    const text = cell.value;
    if (!is<TextValue>(text)) throw new Error("Expected a text");
    return plainCell(new ErrorValue(faultThrow, text.text, null));
}

// The text of an error.
function told(machine: Machine, code: Verified, operation: Call): Cell {
    const receiver = code.body.rows.taken.at(code.body.rows.pool.at(operation.inputs, 0));
    if (!is<Id<Slot>>(receiver)) throw new Error("An error is no constant");
    const value = behind(machine, slotCell(machine, code, receiver).value);
    if (!is<ErrorValue>(value)) throw new Error("Expected an error");
    return plainCell(new TextValue(value.text));
}

function complete(machine: mut<Machine>, source: Source, operation: Call, cell: Cell): void {
    if (operation.result !== null) give(machine, operation.result, cell);
    machine.advance(source);
}

// The type that the reference of a call of `ast` leads to. Null if the account does not have enough.
function asked(machine: mut<Machine>, source: Source, account: mut<Account>, code: Verified, operation: Call): TypeId | null {
    const cell = take(machine, source, account, code, inputOf(code, operation, 0));
    return cell === null ? null : referenced(machine, behind(machine, cell.value));
}

// Enters the body. The operation is complete when that ends, or here for an error that is created and for the node of a type. No other
// function without a body runs while the program is compiled.
export function call(machine: mut<Machine>, source: Source, account: mut<Account>, code: Verified,
    operation: Call): Prohibited | null {
    if (is<EvaluationTarget>(operation.target)) return new Prohibited(machine.keepTrail(source), true, null);
    const target = targetOf(machine, source, code, operation);
    if (is<Id<ExternalKey>>(target)) {
        const row = source.descriptions().callOf(target.position);
        if (row === null) return new Prohibited(machine.keepTrail(source), false, null);
        const subject = row.subject ?? asked(machine, source, account, code, operation);
        const node = subject === null ? null : describe(machine, source, account, row.result, subject);
        if (node !== null) complete(machine, source, operation, node);
        return null;
    }
    if (!permitted(source, target)) return new Prohibited(machine.keepTrail(source), false, null);
    if (is<Id<InstanceKey>>(target)) enter(machine, source, account, operation, target);
    else if (is<Id<ClosureKey>>(target)) enter(machine, source, account, operation, target);
    else {
        const cell = target.same(builtError) ? created(machine, source, account, code, operation) : told(machine, code, operation);
        if (cell !== null) complete(machine, source, operation, cell);
    }
    return null;
}

// What the running body returned in this slot. Without a slot the cell is empty.
export function resultCell(machine: Machine, source: Source, slot: SlotId | null): Cell {
    const code = codeOf(source, machine.frame().code);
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
