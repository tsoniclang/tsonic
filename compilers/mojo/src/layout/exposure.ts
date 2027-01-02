import { PairIndex } from "@base/identity/pair-index";
import { EndValue, EndOffer, EndRange } from "@program/targets/control/cleanup";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Call, type ExpressionKind } from "@core/bodies/expressions";
import { type ExpressionRef } from "@core/bodies/structure";
import { MachineTarget, projection, Storage, storageEnd } from "@core/operations/machine";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import {
    type Binding,
    ConstructorBody,
    Host,
    type Invocation,
    type SelectedBody,
    type Target,
} from "@program/targets/control/bodies";
import type { Suspension, Use } from "@program/targets/control/events";
import type { Definitions } from "@program/targets/definitions";
import { Dependence, instanceTarget, Needs } from "@program/targets/parameters/dependence";
import { routineSubject, type Subject } from "@program/targets/parameters/subject";
import { copiesWhole, movesValue, typedEquality, typedText, ValueUses } from "@program/targets/parameters/uses";
import { kindRecord, kindStaticValue, kindString, kindUnion } from "@types/domains/domains";
import { type TypeId, Variable } from "@types/rows/type-rows";
import { fieldRun, genericClass, declaredPlace } from "./class.js";
import { type Generics, open } from "./generic.js";
import type { Layout } from "./layout.js";
import { loanForm, loanPointer } from "./loan.js";
import { plainType } from "./shape.js";
import { onlyArm, scalar } from "./union.js";

// A concrete step or a call without a sibling's failure edge can require an exact argument.
class Positions {
    forms: Uint32Vector;
    precise: Uint32Vector;

    constructor(count: uint32) {
        this.forms = zeros(count);
        this.precise = zeros(count);
    }
}

// The marks of Mojo: which parameters a body needs in their closed form. Shared carries them to the callers.
export function dependence(
    program: Program,
    layout: Layout,
    generics: Generics,
    source: Definitions,
    exact: mut<PairIndex>,
): Dependence {
    const scope = new Scope(program, layout, generics, source);
    const raised = callExits(scope);
    let needs = new Needs(program.instances());
    let precise = new Needs(program.instances());
    let pinned = false;
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        const subject = routineSubject(program, layout.selected, id);
        if (subject.count === 0 || !layout.demand.body(i)) {
            continue;
        }
        const body = layout.selected.body(id.position, new Host());
        const owner = subject.owner;
        let positions = new Positions(subject.count);
        for (let j: uint32 = 0; j < subject.count; j += 1) {
            // The value of a static argument is written into the code. Only a generic class has its parameters in Mojo.
            const fixed = j < subject.offset && owner !== null && !genericClass(program, owner);
            if (fixed || program.types.kind(subject.actual(program, j)).same(kindStaticValue)) {
                positions.forms.replace(j, 1);
            }
        }
        const receiver = body.signature.receiver;
        // A partly moved receiver has a slot for each field. The constructor fills the fields of its own object.
        let closed =
            body.canSuspend || (receiver !== null && parted(body.binding(receiver)) && !is<ConstructorBody>(body.form));
        const result = source.result(id);
        closed = closed || !generics.written(program, layout, result, body.signature.result.type, null);
        if (result !== null && (!body.signature.result.mode.owned() || recorded(program, result))) {
            shown(program, subject, result, body.signature.result.type, positions.forms);
        }
        closed = closed || slots(scope, body, subject, positions.forms) || values(scope, body, id, subject, positions);
        if (!closed) {
            endings(scope, subject, body, positions.precise);
            exactExits(scope, subject, body, raised, positions.precise);
        }
        if (closed) {
            needs.close(id.position);
        }
        if (!lends(program, body)) {
            needs.hide(id.position);
            precise.hide(id.position);
        }
        for (let j: uint32 = 0; j < subject.count; j += 1) {
            if (positions.precise.at(j) !== 0) {
                precise.mark(i, j);
                pinned = true;
                needs.mark(i, j);
            } else if (positions.forms.at(j) !== 0) {
                needs.mark(id.position, j);
            }
        }
    }
    if (pinned) {
        const required = new Dependence(program, layout.selected, source, move(precise));
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            if (!layout.demand.body(i)) {
                continue;
            }
            const id = new Id<InstanceKey>(i);
            const subject = routineSubject(program, layout.selected, id);
            for (let j: uint32 = 0; j < subject.count; j += 1) {
                if (required.at(id, j)) {
                    exact.insert(i, j, 1);
                }
            }
        }
    }
    return new Dependence(program, layout.selected, source, move(needs));
}

// What the marks are read from.
class Scope {
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;
    readonly generics: borrow<Generics, generics>;
    readonly source: borrow<Definitions, source>;

    constructor(program: Program, layout: Layout, generics: Generics, source: Definitions) {
        this.program = program;
        this.layout = layout;
        this.generics = generics;
        this.source = source;
    }
}

// A failure elsewhere in the body says nothing about the exits of this call.
function callExits(scope: Scope): PairIndex {
    let raised = new PairIndex();
    for (let i: uint32 = 0; i < scope.program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        if (!scope.layout.demand.body(i) || routineSubject(scope.program, scope.layout.selected, id).count === 0) {
            continue;
        }
        const first = scope.source.groups.routine(id).position;
        const body = scope.layout.selected.body(i, new Host());
        for (let j: uint32 = 0; j < body.expressionCount(); j += 1) {
            const row = body.expression(body.expressionRef(j));
            const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
            if (
                row.reachable &&
                is<Call<Use, Invocation>>(kind) &&
                kind.target.fails &&
                instanceTarget(kind) !== null
            ) {
                raised.insert(first, j, 1);
            }
        }
    }
    return move(raised);
}

// Do not substitute a raising application at a call where the selected cleanup has no failure path.
function exactExits(
    scope: Scope,
    subject: Subject,
    body: SelectedBody,
    raised: PairIndex,
    marks: mut<Uint32Vector>,
): void {
    const id = subject.routine;
    if (id === null) {
        return;
    }
    const first = scope.source.groups.routine(id).position;
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        if (raised.lookup(first, i) === null) {
            continue;
        }
        const ref = body.expressionRef(i);
        const row = body.expression(ref);
        const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
        if (!row.reachable || !is<Call<Use, Invocation>>(kind) || kind.target.fails || instanceTarget(kind) === null) {
            continue;
        }
        const key = scope.source.call(id, ref);
        if (key === null) {
            continue;
        }
        const owner = key.owner;
        if (owner !== null) {
            subject.mark(scope.program, owner, marks);
        }
        for (let j: uint32 = 0; j < key.actuals.count; j += 1) {
            subject.mark(scope.program, scope.program.types.argument(key.actuals, j), marks);
        }
    }
}

// Only a selected end needs the type of its value. Passing that value on is still generic.
function endings(scope: Scope, subject: Subject, body: SelectedBody, marks: mut<Uint32Vector>): void {
    const ends = body.endingUses();
    for (let i: uint32 = 0; i < rowCount(ends); i += 1) {
        const end = rowAt(ends, i);
        if (is<EndValue>(end)) {
            if (scope.layout.typedEnd(end.type)) {
                const declared = declaredPlace(scope.program, scope.source, body, end.value);
                stepArguments(scope.program, subject, declared, marks);
            }
        } else if (is<EndRange>(end)) {
            if (scope.layout.typedEnd(end.element)) {
                stepArguments(scope.program, subject, body.binding(end.source).declared, marks);
            }
        } else {
            const binding = body.binding(is<EndOffer>(end) ? end.value : end.binding);
            if (scope.layout.typedEnd(binding.type)) {
                stepArguments(scope.program, subject, binding.declared, marks);
            }
        }
    }
}

// A concrete step takes its entire input type even if some arguments name an indirect payload.
function stepArguments(program: Program, subject: Subject, declared: TypeId | null, marks: mut<Uint32Vector>): void {
    if (declared !== null) {
        exposed(program, declared, subject, marks, true);
    }
}

// A storage end consumes the element at the call, outside the exit plan.
function storageEndPositions(
    scope: Scope,
    subject: Subject,
    call: Call<Use, Invocation>,
    marks: mut<Uint32Vector>,
): void {
    const id = subject.routine;
    const target: borrow<Target> = call.target.target;
    if (id === null || !is<MachineTarget>(target)) {
        return;
    }
    const operation = target.operation;
    if (!is<Storage>(operation) || !operation.action.same(storageEnd)) {
        return;
    }
    const carrier = scope.program.types.carrier(target.type);
    if (carrier === null || !scope.layout.typedEnd(carrier.element)) {
        return;
    }
    const source = scope.source.expression(id, rowAt(call.inputs, 0).expression);
    const open = source === null ? null : scope.program.types.carrier(source);
    stepArguments(scope.program, subject, open === null ? source : open.element, marks);
}

// The inputs and locals of a body. True if one of them has no form with the parameters.
function slots(scope: Scope, body: SelectedBody, subject: Subject, marks: mut<Uint32Vector>): boolean {
    const program: borrow<Program> = scope.program;
    const layout: borrow<Layout> = scope.layout;
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const row = rowAt(body.bindings, i);
        const declared = row.declared;
        if (!scope.generics.written(program, layout, declared, row.type, null)) {
            return true;
        }
        if (declared === null || (row.mode.owned() && !recorded(program, declared))) {
            continue;
        }
        // A capture and a saved frame keep the closed form.
        if (row.storage.captured || row.storage.suspended) {
            exposed(program, declared, subject, marks, false);
        } else {
            shown(program, subject, declared, row.type, marks);
        }
    }
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        const row = body.binding(rowAt(body.signature.parameters, i));
        // An optional loan as an input has no origin that Mojo finds for a number.
        if (row.declared !== null && !row.mode.owned() && onlyArm(program, row.declared) !== null) {
            exposed(program, row.declared, subject, marks, false);
        }
    }
    return false;
}

// The values of its expressions. True if one of them has no form with the parameters.
function values(
    scope: Scope,
    body: SelectedBody,
    id: InstanceId,
    subject: Subject,
    positions: mut<Positions>,
): boolean {
    const program: borrow<Program> = scope.program;
    const layout: borrow<Layout> = scope.layout;
    const source: borrow<Definitions> = scope.source;
    let uses = new ValueUses();
    uses.collect(body);
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        const ref = body.expressionRef(i);
        const row = body.expression(ref);
        if (row.reachable) {
            required(scope, subject, body, ref, positions.forms);
            const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
            if (is<Call<Use, Invocation>>(kind)) {
                storageEndPositions(scope, subject, kind, positions.precise);
            }
        }
        const declared = row.reachable ? source.expression(id, ref) : null;
        if (declared === null || !program.types.at(declared).open) {
            continue;
        }
        if (!scope.generics.written(program, layout, declared, row.type, null)) {
            return true;
        }
        // An operation such as value.clone() can select a method of the closed T.
        // Its concrete receiver cannot be supplied as ReadOf[T, o].
        const target = instanceTarget(row.kind);
        if (
            target !== null &&
            is<Variable>(program.types.at(declared).shape) &&
            source.call(id, ref) === null &&
            source.requirement(id, ref) === null &&
            program.instance(target).application.owner !== null
        ) {
            subject.mark(program, declared, positions.forms);
        }
        // A number has no move of its own: its copy is the move of every other type.
        const gives = uses.given.lookup(id.position, ref.position);
        const moves =
            gives !== null && (gives === movesValue || (gives === copiesWhole && plainType(program, row.type)));
        if (!recorded(program, declared) && (moves || supplied(layout, body, ref))) {
            continue;
        }
        const use: uint32 = uses.formed.lookup(id.position, ref.position) ?? 0;
        const kind = program.types.kind(row.type);
        if (use === typedText || (use === typedEquality && !kind.same(kindString) && !scalar(kind))) {
            exposed(program, declared, subject, positions.forms, false);
        } else {
            shown(program, subject, declared, row.type, positions.forms);
        }
    }
    return false;
}

// Whether every input that is a parameter has the form ReadOf[K, o].
function lends(program: Program, body: SelectedBody): boolean {
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        const row = body.binding(rowAt(body.signature.parameters, i));
        if (row.declared !== null && program.types.at(row.declared).open && !simple(program, row.type)) {
            return false;
        }
    }
    return true;
}

// rule.score(n) needs the object itself. An input is the object, rule: R. A loan that lives on shows it only as ReadOf[R, o].
function required(
    scope: Scope,
    subject: Subject,
    body: SelectedBody,
    ref: ExpressionRef,
    marks: mut<Uint32Vector>,
): void {
    const id = subject.routine;
    const key = id === null ? null : scope.source.requirement(id, ref);
    const position = key === null ? null : subject.position(scope.program, key.owner);
    if (key === null || position === null) {
        return;
    }
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const row = rowAt(body.bindings, i);
        const declared = row.declared;
        if (declared === null || row.mode.owned() || !declared.same(key.owner)) {
            continue;
        }
        if (row.storage.escapes || !takes(body, i)) {
            marks.replace(position, 1);
        }
    }
}

function takes(body: SelectedBody, position: uint32): boolean {
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        if (rowAt(body.signature.parameters, i).position === position) {
            return true;
        }
    }
    return false;
}

// An owned object that loses its fields one by one.
function parted(row: Binding): boolean {
    return row.storage.partial && row.mode.owned();
}

// A value of a parameter that the body only shows has the form ReadOf[K, o]. It serves a text, a number and an object.
// A union is lent in a form of its own.
function shown(program: Program, subject: Subject, declared: TypeId, type: TypeId, marks: mut<Uint32Vector>): void {
    const arm = onlyArm(program, declared);
    const actual = arm === null ? type : onlyArm(program, type);
    const inner = arm ?? declared;
    const position = subject.position(program, inner);
    if (position === null) {
        if (actual !== null && program.types.kind(inner).same(kindRecord)) {
            held(program, subject, inner, actual, marks);
        } else {
            exposed(program, declared, subject, marks, false);
        }
        return;
    }
    if (actual === null || !actual.same(subject.actual(program, position)) || !simple(program, actual)) {
        marks.replace(position, 1);
    }
}

// An owned record can hold loans, so its fields count as well.
function recorded(program: Program, declared: TypeId): boolean {
    return program.types.kind(onlyArm(program, declared) ?? declared).same(kindRecord);
}

// A record shows the values behind its loans: struct Entry[K, V, origin_r] has key: ReadOf[Self.K, Self.origin_r].
// The values that it owns only move with it.
function held(program: Program, subject: Subject, declared: TypeId, type: TypeId, marks: mut<Uint32Vector>): void {
    const fields = fieldRun(program, type);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = program.field(program.at(fields, i));
        const source = program.types.argument(declared, i);
        if (field.content.read() && program.types.open(source)) {
            shown(program, subject, source, field.type, marks);
        }
    }
}

// A text, a number or an object: what ReadOf[K, o] can show.
function simple(program: Program, type: TypeId): boolean {
    const kind = program.types.kind(type);
    return kind.same(kindString) || scalar(kind) || loanForm(program, type, false).same(loanPointer);
}

// The parameters whose native form a body depends on. An owned value that only moves, or ends, has the same text for every
// type.
function exposed(program: Program, type: TypeId, subject: Subject, marks: mut<Uint32Vector>, inside: boolean): void {
    if (!program.types.open(type)) {
        return;
    }
    if (is<Variable>(program.types.at(type).shape)) {
        const position = subject.position(program, type);
        if (position !== null) {
            marks.replace(position, 1);
        }
        return;
    }
    const kind = program.types.kind(type);
    if (open(kind) && !inside) {
        return;
    }
    if (kind.same(kindUnion)) {
        for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
            exposed(program, program.types.member(type, i), subject, marks, inside);
        }
        return;
    }
    for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
        exposed(program, program.types.argument(type, i), subject, marks, true);
    }
}

export function genericOwner(program: Program, body: uint32): TypeId | null {
    const owner = program.instance(new Id<InstanceKey>(body)).application.owner;
    return owner !== null && genericClass(program, owner) ? owner : null;
}

// Whether the expression is a call that gives an owned value. Its text is the same for every type.
function supplied(layout: Layout, body: SelectedBody, ref: ExpressionRef): boolean {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(ref).kind;
    if (!is<Call<Use, Invocation>>(kind)) {
        return false;
    }
    const target: borrow<Target> = kind.target.target;
    if (is<MachineTarget>(target)) {
        return projection(target) === null;
    }
    return (
        is<Id<InstanceKey>>(target) && layout.selected.body(target.position, new Host()).signature.result.mode.owned()
    );
}
