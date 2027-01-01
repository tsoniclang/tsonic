import { IdList } from "../base/identity/list.js";
import type { BodyStamps } from "../core/bodies/structure.js";
import type { Code } from "./part.js";
import { Occurrences, type Specialization } from "./occurrences.js";
import { sealStructure } from "./structure.js";
import { StringJoin } from "./witnesses.js";
import { arithmeticFails } from "../types/builtins/faults.js";
import { Id } from "../base/identity/id.js";
import type { Ways } from "../core/bodies/ways.js";
import { withoutIdleRows } from "./tidy.js";
import { Body, BodyRows, Result, type TemplateTypes } from "../core/bodies/body.js";
import { wholeSlot } from "../core/bodies/fillers.js";
import {
    ArrayBuild,
    ArrayFill,
    Begin,
    Capture,
    ClosureBuild,
    InterfaceBuild,
    Join,
    Quoted,
    Widen,
} from "../core/operations/build.js";
import { Call, CopyTarget, EvaluationTarget, RequirementTarget } from "../core/operations/call.js";
import { Arithmetic, Bound, Compare, Convert, Not, OpenCompute, Test, Unary } from "../core/operations/compute.js";
import { Background, Await, Choose, Leave, ReturnExit, ThrowExit, Yield } from "../core/operations/control.js";
import { LoopMark, ScopeMark } from "../core/storage/marks.js";
import { type Operation, OperationRow } from "../core/operations/operation.js";
import { NamedElement } from "../core/operations/parts.js";
import {
    ArmStep,
    ElementStep,
    FieldStep,
    MemberField,
    Place,
    SharedStep,
    type Step,
    type Taken,
    type Operand,
    TargetStep,
} from "../core/storage/place.js";
import { Run, type BodyPool } from "../core/storage/run.js";
import { ModuleConstantKey } from "../core/storage/key.js";
import { isResult, isTemporary, Slot, type SlotId } from "../core/storage/slot.js";
import { Split } from "../core/operations/split.js";
import { Borrow, Copy, Move, Write } from "../core/operations/transfer.js";
import { Error, is, move, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { kindNever, kindTask, kindVoid, kindUnion } from "../types/domains/domains.js";
import type { TypeId } from "../types/rows/type-rows.js";
import { NumericConversion, NumericOperation } from "../types/domains/operators.js";
import { allOf } from "./retention/kept.js";
import { closed } from "./numbers.js";
import { build, place, test, widen } from "./normalize.js";
import type { Relocation } from "./relocate.js";
import type { SharedFields } from "./shared-fields.js";

function step(map: Relocation, row: Step): Step {
    if (is<FieldStep>(row)) {
        return new FieldStep(row.position, map.type(row.type));
    }
    if (is<SharedStep>(row)) {
        return new SharedStep(row.name, map.type(row.type), row.fields);
    }
    if (is<ElementStep>(row)) {
        return new ElementStep(map.taken(row.index), map.type(row.type), row.bound);
    }
    if (is<ArmStep>(row)) {
        return new ArmStep(map.type(row.type));
    }
    return new TargetStep(map.type(row.type));
}

function absent(fields: SharedFields, type: TypeId): boolean {
    const kind = fields.types.kind(type);
    return kind.same(kindVoid) || kind.same(kindNever);
}

function output(fields: SharedFields, rows: BodyRows, slot: SlotId | null): SlotId | null {
    return slot === null || absent(fields, rows.slots.at(slot).type) ? null : slot;
}

function idle(fields: SharedFields, rows: BodyRows, op: Write): boolean {
    const id = wholeSlot(rows, op.place);
    if (id === null) {
        return false;
    }
    const slot = rows.slots.at(id);
    return (isTemporary(slot) || isResult(slot)) && absent(fields, slot.type);
}

// The template prepared both operands as read inputs. A calculation reads through
// the same loans and keeps the original evaluation order and failure site.
function readOperand(rows: mut<BodyRows>, call: Call, position: uint32, type: TypeId): Operand {
    const value = rows.taken.at(rows.pool.at(call.inputs, position));
    if (!is<Id<Slot>>(value)) {
        return value;
    }
    const path = rows.slots.at(value).content.owned()
        ? new Run<Step, BodyPool>(0, 0)
        : rows.pool.single(rows.steps.add(new TargetStep(type)));
    return rows.places.add(new Place(value, path, type));
}

function call(fields: SharedFields, map: Relocation, op: Call, rows: mut<BodyRows>): Operation {
    const target = op.target;
    if (is<RequirementTarget>(target)) {
        const chosen = map.witnesses.at(target);
        if (is<NumericOperation | StringJoin>(chosen)) {
            const result = op.result;
            if (result === null || op.inputs.count !== 2) {
                throw new Error("Invalid operands of a primitive requirement");
            }
            if (is<StringJoin>(chosen)) {
                return new Join(result, op.inputs);
            }
            const signature = map.type(target.signature);
            const first = readOperand(rows, op, 0, fields.types.parameterType(signature, 0));
            const second = readOperand(rows, op, 1, fields.types.parameterType(signature, 1));
            return new Arithmetic(result, chosen, first, second, arithmeticFails(chosen, null));
        }
        return new Call(output(fields, rows, op.result), chosen, op.inputs);
    }
    if (is<CopyTarget>(target)) {
        const type = map.type(target.type);
        const clone = map.copy(type, target.converting);
        if (clone !== null) {
            return new Call(op.result, clone, op.inputs);
        }
        const value = rows.taken.at(rows.pool.at(op.inputs, 0));
        if (op.result === null || !is<Id<Slot>>(value)) {
            throw new Error("Missing input or result of an explicit copy");
        }
        const step = rows.steps.add(new TargetStep(type));
        const path = rows.pool.single(step);
        return new Copy(op.result, rows.places.add(new Place(value, path, type)));
    }
    if (!is<EvaluationTarget>(target)) {
        return new Call(output(fields, rows, op.result), map.target(fields.types, target), op.inputs);
    }
    const value = map.answer(target);
    if (value === null) {
        return op;
    }
    const result = op.result;
    if (result === null) {
        throw new Error("A required expression must have a value");
    }
    const type = rows.slots.at(result).type;
    const steps = new Run<Step, BodyPool>(0, 0);
    if (is<Id<ModuleConstantKey>>(value)) {
        return new Copy(result, rows.places.add(new Place(value, steps, type)));
    }
    return new Write(rows.places.add(new Place(result, steps, type)), value, null);
}

function prepared(fields: SharedFields, map: Relocation, op: Borrow | Copy | Move, rows: mut<BodyRows>): Operation {
    // These are distinct operation payloads. Tsonic needs the arm for
    // each field read, even though all three use the names result and place.
    const slot = is<Borrow>(op) ? op.result : is<Copy>(op) ? op.result : op.result;
    const type = map.view(slot.position);
    if (type === null) {
        return is<Borrow>(op) ? new Borrow(op.result, op.place, op.access, map.type(op.view)) : op;
    }
    let place = is<Borrow>(op) ? op.place : is<Copy>(op) ? op.place : op.place;
    const stored: Place = rows.places.at(place);
    if (!stored.type.same(type) && !fields.types.kind(type).same(kindUnion)) {
        let steps = new IdList<Step>();
        for (let i: uint32 = 0; i < stored.steps.count; i += 1) {
            steps.append(rows.pool.at(stored.steps, i));
        }
        steps.append(rows.steps.add(new ArmStep(type)));
        const path = rows.pool.run(steps);
        place = rows.places.add(new Place(stored.root, path, type));
    }
    if (is<Borrow>(op)) {
        return new Borrow(op.result, place, op.access, type);
    }
    return is<Copy>(op) ? new Copy(op.result, place) : new Move(op.result, place);
}

function operation(
    fields: SharedFields,
    map: Relocation,
    written: Operation,
    rows: mut<BodyRows>,
    position: uint32,
): Operation {
    const op = is<OpenCompute>(written) ? closed(fields.types, map, written) : written;
    if (is<Write>(op)) {
        return new Write(op.place, map.taken(op.value), op.view === null ? null : map.type(op.view));
    }
    if (is<Borrow | Copy | Move>(op)) {
        return prepared(fields, map, op, rows);
    }
    if (is<Call>(op)) {
        const applied = map.selected(position);
        if (applied !== null) {
            return new Call(output(fields, rows, op.result), applied.target, op.inputs);
        }
        return call(fields, map, op, rows);
    }
    if (is<Arithmetic>(op)) {
        const pair = new NumericOperation(op.operator, op.domain, op.policy);
        return new Arithmetic(
            op.result,
            pair,
            map.operand(op.left),
            map.operand(op.right),
            map.fails(position, op.fails),
        );
    }
    if (is<Unary>(op)) {
        const unary = new NumericOperation(op.operator, op.domain, op.policy);
        return new Unary(op.result, unary, map.operand(op.operand));
    }
    if (is<Compare>(op)) {
        return new Compare(op.result, op.relation, op.subject, map.operand(op.left), map.operand(op.right));
    }
    if (is<Not>(op)) {
        return new Not(op.result, map.operand(op.operand));
    }
    if (is<Convert>(op)) {
        const conversion = new NumericConversion(op.from, op.to, op.policy);
        return new Convert(op.result, conversion, map.operand(op.operand), map.fails(position, op.fails));
    }
    if (is<Bound>(op)) {
        return new Bound(
            map.operand(op.index),
            map.operand(op.length),
            op.comparison,
            map.fails(position, op.fails),
            op.acknowledged,
        );
    }
    if (is<Test>(op)) {
        return test(fields, map, op, rows);
    }
    if (is<Begin>(op)) {
        return new Begin(op.result, map.type(op.type));
    }
    if (is<ArrayBuild>(op)) {
        return new ArrayBuild(op.result, map.type(op.type), op.elements);
    }
    if (is<ArrayFill>(op)) {
        return new ArrayFill(op.result, map.type(op.type));
    }
    if (is<Quoted>(op)) {
        return new Quoted(op.result, map.type(op.type), map.quotation(op.quotation));
    }
    if (is<Widen>(op)) {
        return widen(map, op, rows);
    }
    if (is<ClosureBuild>(op)) {
        return new ClosureBuild(op.result, map.closure(op.body), op.captures, op.exclusive);
    }
    if (is<InterfaceBuild>(op)) {
        return build(map, op, rows);
    }
    if (is<Choose>(op)) {
        return new Choose(map.operand(op.test), op.yes, op.no);
    }
    if (is<Leave>(op)) {
        const exit = op.exit;
        if (is<ReturnExit>(exit)) {
            return new Leave(new ReturnExit(output(fields, rows, exit.value)));
        }
        if (is<ThrowExit>(exit)) {
            return new Leave(new ThrowExit(map.taken(exit.error)));
        }
    }
    if (is<Split>(op)) {
        return new Split(op.first, op.second, op.source, map.operand(op.at), map.fails(position, op.fails));
    }
    if (is<Await>(op)) {
        return new Await(output(fields, rows, op.result), map.taken(op.task));
    }
    if (is<Yield>(op)) {
        return new Yield(map.taken(op.value));
    }
    return op;
}

// Keep local ids through substitution. Tidy numbers the remaining rows before verification.
export function substitute(
    change: Specialization,
    code: Code,
    template: owned<TemplateTypes | null>,
    selected: mut<Ways>,
    stamps: mut<BodyStamps>,
): Body {
    const body: borrow<Body> = code.body;
    const rows: borrow<BodyRows> = body.rows;
    let result = new BodyRows(stamps.next());
    const fields: borrow<SharedFields> = change.fields;
    const map: borrow<Relocation> = change.map;
    let kept = allOf(body);
    const ids = new Occurrences(body, result, change);
    let corresponding = map.quotes.count() === 0;
    result.pool = rows.pool.copy();
    for (let i: uint32 = 0; i < rows.slots.count(); i += 1) {
        const slot = rows.slots.at(new Id<Slot>(i));
        const view = map.view(i);
        if (view !== null) {
            corresponding = false;
        }
        result.slots.add(new Slot(slot.role, view ?? map.type(slot.type), slot.content, slot.name, slot.scope));
    }
    for (let i: uint32 = 0; i < rows.members.count(); i += 1) {
        const member = rows.members.at(new Id<MemberField>(i));
        result.members.add(new MemberField(map.type(member.member), member.position));
    }
    for (let i: uint32 = 0; i < rows.steps.count(); i += 1) {
        result.steps.add(step(map, rows.steps.at(new Id<Step>(i))));
    }
    for (let i: uint32 = 0; i < rows.places.count(); i += 1) {
        const projected = place(map, fields, rows.places.at(new Id<Place>(i)), result);
        result.places.add(projected);
    }
    for (let i: uint32 = 0; i < rows.taken.count(); i += 1) {
        result.taken.add(map.taken(rows.taken.at(new Id<Taken>(i))));
    }
    for (let i: uint32 = 0; i < rows.captures.count(); i += 1) {
        const capture = rows.captures.at(new Id<Capture>(i));
        result.captures.add(new Capture(capture.value, capture.source, capture.use));
    }
    for (let i: uint32 = 0; i < rows.elements.count(); i += 1) {
        result.elements.add(rows.elements.at(new Id<NamedElement>(i)));
    }
    for (let i: uint32 = 0; i < rows.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        const row = rows.operations.at(id);
        const own = operation(fields, map, row.operation, result, i);
        if (is<Call>(own)) {
            const selectedCall = map.selected(i);
            if (selectedCall !== null) {
                corresponding = false;
                if (own.result !== null && selectedCall.widen !== null) {
                    kept.widen(id, selectedCall.widen);
                }
            }
        }
        // A generic payload read can close to a view of several arms.
        // Its place now names the actual storage, its result the view.
        const read = is<Borrow>(own) ? own.place : is<Copy>(own) ? own.place : is<Move>(own) ? own.place : null;
        const output = is<Borrow>(own) ? own.result : is<Copy>(own) ? own.result : is<Move>(own) ? own.result : null;
        if (read !== null && output !== null) {
            const from = result.places.at(read).type;
            const to = result.slots.at(output).type;
            // Only a change of storage requires a union operation. A checked
            // scalar and its base occupy the same storage after projection.
            if (!fields.types.representation(from).same(fields.types.representation(to))) {
                kept.convert(id);
            }
        }
        if (is<Write>(own) && idle(fields, result, own)) {
            kept.drop(id);
        }
        if (is<Background>(own) && !fields.types.kind(result.slots.at(own.value).type).same(kindTask)) {
            kept.drop(id);
        }
        const written = result.record(new OperationRow(row.origin, move(own)), ids.link(id, 0));
        if (!written.same(id)) {
            throw new Error("Substitution changed the operation position");
        }
    }
    for (let i: uint32 = 0; i < rows.scopes.count(); i += 1) {
        result.scopes.add(new ScopeMark());
    }
    for (let i: uint32 = 0; i < rows.loops.count(); i += 1) {
        result.loops.add(new LoopMark());
    }
    const given = body.result;
    const type = given === null ? null : map.type(given.type);
    const value = given === null || type === null || absent(fields, type) ? null : new Result(type, given.content);
    kept.project(code.ways, selected);
    if (corresponding) {
        result.template = move(template);
    }
    sealStructure(ids, result);
    return withoutIdleRows(new Body(move(result), body.inputs, body.captures, value, body.root), kept, stamps);
}
