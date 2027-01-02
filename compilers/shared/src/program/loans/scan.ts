import {
    listLen,
    ListAction,
    MachineTarget,
    projection,
    ReplaceValue,
    Storage,
    storageTransfer,
} from "../../core/operations/machine.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Body } from "../../core/bodies/body.js";
import {
    type ArrayBuild,
    type ArrayFill,
    type Begin,
    ClosureBuild,
    type Complete,
    InterfaceBuild,
    type Join,
    type Quoted,
    Widen,
} from "../../core/operations/build.js";
import {
    Call,
    releasedElement,
    machineElementUse,
    externalOfTarget,
    SlotTarget,
    ValueTarget,
} from "../../core/operations/call.js";
import {
    type Arithmetic,
    type Bound,
    Compare,
    type Convert,
    type Not,
    type OpenCompute,
    type Test,
    type Unary,
} from "../../core/operations/compute.js";
import { CallableConstant, type Constant } from "../../core/storage/constant.js";
import type {
    Background,
    Advance,
    Await,
    Choose,
    Leave,
    Loop,
    Protect,
    Scope,
    Start,
    Yield,
} from "../../core/operations/control.js";
import { partSlots, resultOf } from "../../core/bodies/inputs.js";
import type { ClosureKey, DeliveryKey, ExternalKey, InstanceId, InstanceKey } from "../../core/storage/key.js";
import {
    type Cleanup,
    type CleanupPart,
    ElementsPart,
    type Field,
    FieldPart,
    partType,
} from "../../core/storage/layout.js";
import type { Operation, OperationId } from "../../core/operations/operation.js";
import { type Parts, Unpack, type UnpackList } from "../../core/operations/parts.js";
import type { Operand, Taken } from "../../core/storage/place.js";
import { type Action, EndRemaining, Lose, Range, RunEnd } from "../../core/bodies/release.js";
import { Value } from "../../core/bodies/ways.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { Split } from "../../core/operations/split.js";
import { Borrow, Copy, Move, Pin, type Unpin, Write } from "../../core/operations/transfer.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount } from "../../platform/list.js";
import { hasSeparateElements, kindAbsence, kindCallable } from "../../types/domains/domains.js";
import { compareIdentity, PlainSubject } from "../../types/domains/operators.js";
import type { ResultBinding } from "../../types/rows/origins.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { BodyList } from "../rows/body-list.js";
import { inputCount, type LoanNodes } from "./nodes.js";
import { LoanPlaces } from "./place.js";
import { LoanTable } from "./table.js";
import type { Outside } from "../types/outside.js";
import type { Program } from "../rows/program.js";
import type { DemandIndex } from "../rows/demand.js";

// One body, while its operations are read.
class LoanBody {
    readonly program: borrow<Program, program>;
    readonly bodies: borrow<BodyList, bodies>;
    readonly nodes: borrow<LoanNodes, nodes>;
    readonly number: uint32;
    readonly body: borrow<Body, program>;
    readonly code: borrow<Verified, program>;
    readonly places: origins<LoanPlaces, { program: program; nodes: nodes; rows: program }>;

    constructor(program: Program, bodies: BodyList, nodes: LoanNodes, number: uint32) {
        this.program = program;
        this.bodies = bodies;
        this.nodes = nodes;
        this.number = number;
        this.body = bodies.code(program, number).body;
        this.code = bodies.code(program, number);
        this.places = new LoanPlaces(program, nodes, bodies.code(program, number).body.rows, number);
    }

    // The node of a value that is a loan.
    loan(value: Taken): uint32 | null {
        if (!is<Id<Slot>>(value)) {
            return null;
        }
        return this.body.rows.slots.at(value).content.owned() ? null : this.nodes.slot(this.number, value);
    }

    type(value: Taken): TypeId {
        if (is<Id<Slot>>(value)) {
            return this.body.rows.slots.at(value).type;
        }
        const constant = this.program.rows.constants.at(value);
        if (!is<CallableConstant>(constant)) {
            throw new Error("Expected a function");
        }
        return constant.type;
    }

    taken(call: Call, position: uint32): Taken {
        return this.body.rows.taken.at(this.body.rows.pool.at(call.inputs, position));
    }

    // What a call gives to the input of the function that it reaches.
    input(call: Call, position: uint32): uint32 | null {
        const target = call.target;
        if (is<Id<InstanceKey>>(target)) {
            return this.nodes.slots.listed(this.program, this.bodies, target.position, false, position);
        }
        if (is<Id<ExternalKey>>(target)) {
            return this.nodes.outside;
        }
        if (is<ValueTarget>(target)) {
            return this.nodes.functionInput(this.type(target.callee), position);
        }
        if (is<SlotTarget>(target)) {
            return position === 0 ? null : this.nodes.member(this.type(this.taken(call, 0)), target.position, position);
        }
        return null;
    }

    // Where the result of the call comes from.
    output(call: Call): uint32 | null {
        const target = call.target;
        if (is<Id<InstanceKey>>(target)) {
            return this.nodes.slots.result(this.program, this.bodies, target.position);
        }
        if (is<Id<ExternalKey>>(target)) {
            return this.nodes.outside;
        }
        if (is<ValueTarget>(target)) {
            return this.nodes.functionResult(this.program, this.type(target.callee));
        }
        return is<SlotTarget>(target)
            ? this.nodes.member(this.type(this.taken(call, 0)), target.position, call.inputs.count)
            : null;
    }
}

// An interface that the program also receives from outside has two possible implementations at a call.
function mixed(at: LoanBody, call: Call, outside: Outside): boolean {
    if (!is<SlotTarget>(call.target)) {
        return false;
    }
    const type = at.type(at.taken(call, 0));
    return at.nodes.view(type) !== null && outside.gives(type);
}

// An external result can name its supplying loan without joining
// unrelated actuals via the shared outside node.
function returnedLoan(
    table: mut<LoanTable>,
    binding: ResultBinding,
    row: uint32,
    source: uint32 | null,
    result: uint32,
): void {
    if (source === null) {
        return;
    }
    const origin = binding.at(row);
    if (origin.carried || origin.fieldCount() !== 0) {
        table.part(source, result, false);
    } else {
        table.same(source, result);
    }
}

function returnedActuals(table: mut<LoanTable>, at: LoanBody, call: Call, result: uint32): void {
    const external = externalOfTarget(call.target);
    if (external === null) {
        return;
    }
    const signature = at.program.external(external).signature;
    const binding = at.program.types.binding(signature.origins);
    const offset: uint32 = signature.receiver ? 1 : 0;
    for (let i: uint32 = 0; i < binding.count(); i += 1) {
        const parameter = binding.at(i).parameter;
        const position: uint32 = parameter === null ? 0 : parameter + offset;
        returnedLoan(table, binding, i, at.loan(at.taken(call, position)), result);
    }
}

function scanCall(table: mut<LoanTable>, at: LoanBody, call: Call, outside: Outside, id: OperationId): void {
    const both = mixed(at, call, outside);
    for (let position: uint32 = 0; position < call.inputs.count; position += 1) {
        const loan = at.loan(at.taken(call, position));
        if (loan === null) {
            continue;
        }
        table.same(loan, at.input(call, position));
        if (both && position !== 0) {
            table.same(loan, at.nodes.outside);
        }
    }
    const result = call.result;
    if (result !== null) {
        const loan = at.loan(result);
        if (loan !== null) {
            table.same(at.output(call), loan);
            returnedActuals(table, at, call, loan);
            if (both) {
                table.same(at.nodes.outside, loan);
            }
        }
    }
    const target = call.target;
    if (!is<MachineTarget>(target) || call.inputs.count === 0) {
        return;
    }
    const first = at.taken(call, 0);
    const receiver = at.loan(first);
    if (receiver === null) {
        return;
    }
    const action = target.operation;
    if (projection(target) !== null) {
        const part = result === null ? null : at.loan(result);
        if (part !== null) {
            table.part(receiver, part, hasSeparateElements(at.program.types.kind(at.type(first))));
        }
        return;
    }
    if (is<ReplaceValue>(action)) {
        table.change(receiver, true, at.number, id);
        return;
    }
    const access = machineElementUse(target);
    if (is<Storage>(action)) {
        if (storageTransfer.same(action.action)) {
            const other = at.taken(call, 2);
            const source = at.loan(other);
            if (source !== null) {
                table.same(receiver, source);
                table.change(source, false, at.number, id);
            }
        } else if (access === null) {
            return;
        }
    } else if (!is<ListAction>(action) || listLen.same(action.action)) {
        return;
    }
    table.change(receiver, false, at.number, id);
    if (access === null || !access.use.releases) {
        return;
    }
    if (is<Storage>(action)) {
        // End runs the slot's cleanup. The empty block has no element cleanup of its own.
        const element = releasedElement(at.program.types, call.target);
        const released = element === null ? null : at.nodes.released(element);
        if (released !== null) {
            table.part(receiver, released, hasSeparateElements(at.program.types.kind(access.type)));
        }
    } else {
        table.same(receiver, at.nodes.released(access.type));
    }
}

// Unpack transfers each borrowed field's loan unchanged to its own result slot in layout order.
// Include the slots for fields that the pattern leaves unnamed.
function scanUnpack(table: mut<LoanTable>, at: LoanBody, unpack: Unpack): void {
    const fields = at.program.rows.fieldsOf(at.type(unpack.value));
    if (fields === null || fields.count !== unpack.parts.count) {
        throw new Error("A value is taken apart with other fields");
    }
    for (let position: uint32 = 0; position < fields.count; position += 1) {
        const into = at.loan(at.body.rows.pool.at<Slot>(unpack.parts, position));
        if (into !== null) {
            const field = at.program.rows.pool.at<Field>(fields, position);
            table.same(at.nodes.field(field), into);
        }
    }
}

// Each half is a part of the source.
function scanSplit(table: mut<LoanTable>, at: LoanBody, split: Split): void {
    const source = at.nodes.slot(at.number, split.source);
    const crosses = hasSeparateElements(at.program.types.kind(at.body.rows.slots.at(split.source).type));
    table.part(source, at.nodes.slot(at.number, split.first), crosses);
    table.part(source, at.nodes.slot(at.number, split.second), crosses);
}

function scanClosure(table: mut<LoanTable>, at: LoanBody, build: ClosureBuild): void {
    const body = at.bodies.closure(build.body);
    for (let position: uint32 = 0; position < build.captures.count; position += 1) {
        const capture = at.body.rows.captures.at(at.body.rows.pool.at(build.captures, position));
        table.same(at.loan(capture.value), at.nodes.slots.listed(at.program, at.bodies, body, true, position));
    }
}

function scanInterface(table: mut<LoanTable>, at: LoanBody, build: InterfaceBuild): void {
    const view = at.nodes.view(at.type(build.result));
    const loan = at.loan(build.value);
    if (view === null) {
        throw new Error("Missing view of an interface");
    }
    if (loan === null) {
        table.owned.replace(view, 1);
        return;
    }
    const result = at.nodes.slot(at.number, build.result);
    table.same(loan, result);
    table.same(result, view);
}

function identity(operation: Compare): boolean {
    const subject = operation.subject;
    return is<PlainSubject>(subject) && subject.same(compareIdentity);
}

function scanCompare(table: mut<LoanTable>, at: LoanBody, value: Operand): void {
    if (is<Id<Constant>>(value)) {
        return;
    }
    const start = at.places.start(value);
    table.compared.replace(start.node, 1);
}

// Callers pass their inputs through the widened signature. The supplier
// returns its own result in the opposite direction.
function widen(table: mut<LoanTable>, at: LoanBody, operation: Widen): void {
    table.same(at.loan(operation.value), at.loan(operation.result));
    const from = operation.from;
    const to = operation.to;
    if (
        from.same(to) ||
        !at.program.types.kind(from).same(kindCallable) ||
        !at.program.types.kind(to).same(kindCallable)
    ) {
        return;
    }
    for (let i: uint32 = 0; i < at.program.types.parameterCount(to); i += 1) {
        table.same(at.nodes.functionInput(to, i), at.nodes.functionInput(from, i));
    }
    table.same(at.nodes.functionResult(at.program, from), at.nodes.functionResult(at.program, to));
}

function scanOperation(
    table: mut<LoanTable>,
    at: LoanBody,
    operation: Operation,
    outside: Outside,
    id: OperationId,
): void {
    if (is<Borrow>(operation)) {
        const start = at.places.start(operation.place);
        table.lend(start, at.nodes.slot(at.number, operation.result), at.number, operation.place);
    } else if (is<Copy>(operation)) {
        table.same(at.places.held(operation.place), at.nodes.slot(at.number, operation.result));
    } else if (is<Move>(operation)) {
        const held = at.places.held(operation.place);
        if (held !== null) {
            table.same(held, at.nodes.slot(at.number, operation.result));
        } else {
            table.write(at.places.start(operation.place), at.number, id);
        }
    } else if (is<Write>(operation)) {
        const held = at.places.held(operation.place);
        if (held !== null) {
            table.same(at.loan(operation.value), held);
        } else {
            table.write(at.places.start(operation.place), at.number, id);
        }
    } else if (is<Call>(operation)) {
        scanCall(table, at, operation, outside, id);
    } else if (is<Widen>(operation)) {
        widen(table, at, operation);
    } else if (is<Unpack>(operation)) {
        scanUnpack(table, at, operation);
    } else if (is<Split>(operation)) {
        scanSplit(table, at, operation);
    } else if (is<ClosureBuild>(operation)) {
        scanClosure(table, at, operation);
    } else if (is<InterfaceBuild>(operation)) {
        scanInterface(table, at, operation);
    } else if (is<Compare>(operation)) {
        if (!identity(operation)) {
            return;
        }
        scanCompare(table, at, operation.left);
        scanCompare(table, at, operation.right);
    } else {
        withoutLoan(operation);
    }
}

// A new operation needs a decision here even if no test uses it to pass on a loan.
function withoutLoan(
    _operation:
        | Pin
        | Unpin
        | Arithmetic
        | Unary
        | Not
        | Convert
        | OpenCompute
        | Bound
        | Test
        | Begin
        | Complete
        | ArrayBuild
        | ArrayFill
        | Join
        | Quoted
        | UnpackList
        | Scope
        | Choose
        | Loop
        | Protect
        | Leave
        | Start
        | Background
        | Await
        | Yield
        | Advance,
): void {}

// An edge added elsewhere, even to the same slot, does not account for this operation.
function checkResult(table: LoanTable, at: LoanBody, first: uint32, slot: SlotId): void {
    const loan = at.loan(slot);
    if (loan === null) {
        return;
    }
    for (let edge = first; edge < rowCount(table.edges); edge += 1) {
        if (rowAt(table.edges, edge).to === loan) {
            return;
        }
    }
    throw new Error("The loan in the result of an operation has no source");
}

function checkResults(table: LoanTable, at: LoanBody, first: uint32, operation: Operation): void {
    const whole: borrow<Operation> = operation;
    if (is<Pin>(operation)) {
        return;
    }
    if (is<Parts>(operation)) {
        const slots = partSlots(at.body.rows, operation);
        for (let position: uint32 = 0; position < slots.count(); position += 1) {
            checkResult(table, at, first, slots.at(position));
        }
        return;
    }
    if (
        is<Widen>(operation) &&
        (is<Id<Constant>>(operation.value) || at.program.types.kind(operation.from).same(kindAbsence))
    ) {
        return;
    }
    const result = resultOf(whole);
    if (result !== null) {
        checkResult(table, at, first, result);
    }
}

// A release lends the value to the hook of its type.
function scanReleases(table: mut<LoanTable>, at: LoanBody): void {
    for (let i: uint32 = 0; i < at.code.actionCount(); i += 1) {
        const work = at.code.action(new Id<Action>(i)).work;
        if (is<RunEnd>(work)) {
            const step = at.code.release(work.step);
            if (step.plain) {
                continue;
            }
            const released = at.nodes.released(at.code.body.place(step.place).type);
            if (released !== null) {
                table.lend(at.places.start(step.place), released, at.number, step.place);
            }
        } else if (is<EndRemaining>(work)) {
            const parts = at.code.remaining(work.parts);
            // The shortening call already connects its receiver to the
            // collection end. Only whole parts introduce a separate source.
            if (is<Range>(parts.live)) {
                continue;
            }
            const source = parts.source;
            const released = at.nodes.released(at.body.slot(source).type);
            if (released !== null) {
                table.part(at.nodes.slot(at.number, source), released, false);
            }
        } else if (is<Lose>(work)) {
            const source = work.result;
            if (!is<Value>(source) || !source.mode.owned()) {
                continue;
            }
            const released = at.nodes.released(source.type);
            if (released !== null) {
                table.part(at.nodes.slot(at.number, source.slot), released, false);
            }
        }
    }
}

// What the program has beside its bodies.
class LoanProgram {
    private readonly program: borrow<Program, program>;
    private readonly bodies: borrow<BodyList, bodies>;
    private readonly nodes: borrow<LoanNodes, nodes>;
    private shared: PairIndex;

    constructor(program: Program, bodies: BodyList, nodes: LoanNodes) {
        this.program = program;
        this.bodies = bodies;
        this.nodes = nodes;
        this.shared = new PairIndex();
    }

    // A function that is a value of this type. A caller knows only the type.
    share(this: mut<LoanProgram>, table: mut<LoanTable>, type: TypeId, body: uint32 | null): void {
        const count = this.program.types.parameterCount(type);
        if (this.shared.insert(type.position, body === null ? 0 : body + 1, 0) !== null) {
            return;
        }
        for (let position: uint32 = 0; position < count; position += 1) {
            const own =
                body === null
                    ? this.nodes.outside
                    : this.nodes.slots.listed(this.program, this.bodies, body, false, position);
            table.unify(this.nodes.functionInput(type, position), own);
        }
        const result = body === null ? this.nodes.outside : this.nodes.slots.result(this.program, this.bodies, body);
        const output = this.nodes.functionResult(this.program, type);
        table.unify(output, result);
        if (body === null) {
            const binding = this.program.types.resultBinding(type);
            if (!binding.access.value()) {
                for (let i: uint32 = 0; i < binding.count(); i += 1) {
                    const parameter = binding.at(i).parameter;
                    if (parameter !== null) {
                        returnedLoan(table, binding, i, this.nodes.functionInput(type, parameter), output);
                    }
                }
            }
        }
    }

    // Outside code can supply a function value or call one, even inside another value.
    functions(this: mut<LoanProgram>, table: mut<LoanTable>, outside: Outside, selected: DemandIndex | null): void {
        for (let position: uint32 = 0; position < this.program.types.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (
                outside.crosses(type) &&
                this.program.types.kind(type).same(kindCallable) &&
                !this.program.types.open(type)
            ) {
                this.share(table, type, null);
            }
        }
        const values = selected === null ? this.program.values() : selected.constantCount();
        for (let position: uint32 = 0; position < values; position += 1) {
            const id = selected === null ? new Id<Constant>(position) : selected.constantAt(position);
            const constant = this.program.value(id);
            if (!is<CallableConstant>(constant)) {
                continue;
            }
            const target = constant.target;
            const body: uint32 | null = is<Id<InstanceKey>>(target) ? this.bodies.instance(target) : null;
            const type: TypeId = constant.type;
            this.share(table, type, body);
        }
    }

    private implementation(table: mut<LoanTable>, seen: TypeId, member: uint32, id: InstanceId): void {
        const count = inputCount(this.program, id);
        const body = this.bodies.instance(id);
        for (let position: uint32 = 0; position <= count; position += 1) {
            const shared = this.nodes.member(seen, member, position);
            table.unify(
                shared,
                position === count
                    ? this.nodes.slots.result(this.program, this.bodies, body)
                    : this.nodes.slots.listed(this.program, this.bodies, body, false, position),
            );
        }
        table.same(this.nodes.view(seen), this.nodes.member(seen, member, 0));
    }

    // The value of an interface that owns its object has it in a place of its own.
    interfaces(table: mut<LoanTable>, selected: DemandIndex | null): void {
        for (let position: uint32 = 0; position < this.program.rows.deliveries.count(); position += 1) {
            const id = new Id<DeliveryKey>(position);
            if (selected !== null && !selected.delivery(id)) {
                continue;
            }
            const delivery = this.program.delivery(id);
            for (let member: uint32 = 0; member < delivery.functions.count; member += 1) {
                this.implementation(
                    table,
                    delivery.seen,
                    member,
                    this.program.rows.pool.at(delivery.functions, member),
                );
            }
            const whole = this.nodes.released(delivery.seen);
            const object = this.nodes.released(delivery.concrete);
            if (whole !== null && object !== null) {
                table.part(whole, object, true);
            }
        }
    }

    private crosses(type: TypeId, part: CleanupPart): boolean {
        if (is<ElementsPart>(part)) {
            return hasSeparateElements(this.program.types.kind(type));
        }
        return is<FieldPart>(part) && this.program.rows.shared(type);
    }

    releases(table: mut<LoanTable>, selected: DemandIndex | null): void {
        for (let position: uint32 = 0; position < this.program.rows.cleanups.count(); position += 1) {
            const cleanup = this.program.rows.cleanups.at(new Id<Cleanup>(position));
            if (selected !== null && !selected.release(cleanup.type)) {
                continue;
            }
            const whole = this.nodes.released(cleanup.type);
            if (whole === null) {
                throw new Error("Missing release of a type");
            }
            const hook = cleanup.hook;
            if (hook !== null) {
                table.same(whole, this.nodes.slots.listed(this.program, this.bodies, hook.position, false, 0));
            }
            for (let next: uint32 = 0; next < cleanup.parts.count; next += 1) {
                const part = this.program.rows.parts.at(this.program.rows.pool.at(cleanup.parts, next));
                const inner = this.nodes.released(partType(part));
                if (inner !== null) {
                    table.part(whole, inner, this.crosses(cleanup.type, part));
                }
            }
        }
    }

    // A function value owns some of its captures and releases them with itself.
    captures(table: mut<LoanTable>, id: Id<ClosureKey>): void {
        const code: borrow<Body> = this.program.rows.closures.at(id).code.body;
        const number = this.bodies.closure(id);
        for (let position: uint32 = 0; position < code.captures.count; position += 1) {
            const slot = code.rows.pool.at(code.captures, position);
            const row = code.rows.slots.at(slot);
            const released = this.nodes.released(row.type);
            if (row.content.owned() && released !== null) {
                table.part(this.nodes.slot(number, slot), released, false);
            }
        }
    }
}

// Reads every operation of a program that makes, passes on or uses a loan. An entry has no call operation for its outside caller.
export function scanLoans(
    program: Program,
    bodies: BodyList,
    known: LoanNodes,
    outside: Outside,
    selected: DemandIndex | null,
): LoanTable {
    let table = new LoanTable(known.count());
    let others = new LoanProgram(program, bodies, known);
    for (let number: uint32 = 0; number < bodies.count; number += 1) {
        if (selected !== null && !selected.body(number)) {
            continue;
        }
        const at = new LoanBody(program, bodies, known, number);
        for (let id = at.code.nextReached(0); id !== null; id = at.code.nextReached(id.position + 1)) {
            const row = at.body.row(id).operation;
            const operation = selected !== null && is<Call>(row) ? selected.call(number, id, row) : row;
            const first = rowCount(table.edges);
            scanOperation(table, at, operation, outside, id);
            checkResults(table, at, first, operation);
            if (is<ClosureBuild>(operation)) {
                others.share(table, at.body.rows.slots.at(operation.result).type, bodies.closure(operation.body));
            }
        }
        scanReleases(table, at);
    }
    for (let position: uint32 = 0; position < program.closures(); position += 1) {
        const id = new Id<ClosureKey>(position);
        if (selected === null || selected.body(bodies.closure(id))) {
            others.captures(table, id);
        }
    }
    others.functions(table, outside, selected);
    others.interfaces(table, selected);
    others.releases(table, selected);
    return move(table);
}
