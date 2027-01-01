import { PairIndex } from "@base/identity/pair-index";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Call, type ExpressionKind } from "@core/bodies/expressions";
import type { ExpressionRef } from "@core/bodies/structure";
import { MachineTarget, projection } from "@core/operations/machine";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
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
import { kindRecord, kindStaticValue, kindString, kindUnion } from "@types/domains/domains";
import { type TypeId, Variable } from "@types/rows/type-rows";
import { fieldRun } from "./class.js";
import { genericClass, type Generics, open } from "./generic.js";
import type { Layout } from "./layout.js";
import { loanForm, loanPointer } from "./loan.js";
import { plainType } from "./shape.js";
import { routineSubject, type Subject } from "./subject.js";
import { onlyArm, scalar } from "./union.js";

// How a body uses the values of its expressions.
export class ValueUses {
    // By body and expression: 1 if its value moves to a new owner, 2 if a copy of a whole
    // variable does, 3 for any other copy.
    given: PairIndex;
    // The operands whose text depends on the native type: 1 always, 2 unless the type is a text or a number.
    formed: PairIndex;

    constructor() {
        this.given = new PairIndex();
        this.formed = new PairIndex();
    }
}

// What a body needs to know about its parameters, before the bodies are grouped.
export class Exposures {
    // By instance and position: the body depends on the native form of this argument.
    private marks: PairIndex;
    // By instance: one if the body cannot be written with the parameters.
    private closed: Uint32Vector;
    // By the first application of a routine: one if a function can choose between its bodies by the type, two if a body
    // with parameters asks for that.
    private choosers: Uint32Vector;
    // By instance: the first application of the same declaration, whatever functions its body calls.
    private firsts: Uint32Vector;

    constructor(program: Program, layout: Layout, generics: Generics, source: Definitions, uses: ValueUses) {
        const bodies = program.instances();
        this.marks = new PairIndex();
        this.closed = zeros(bodies);
        this.choosers = zeros(bodies);
        this.firsts = zeros(bodies);
        let heads = new PairIndex();
        for (let i: uint32 = 0; i < bodies; i += 1) {
            const declaration = program.rows.generic(new Id<InstanceKey>(i));
            const head = declaration === null ? null : heads.insert(declaration.position, 0, i);
            this.firsts.replace(i, head ?? i);
        }
        for (let i: uint32 = 0; i < bodies; i += 1) {
            const subject = routineSubject(program, layout, new Id<InstanceKey>(i));
            if (subject.count !== 0 && layout.demand.body(i)) {
                this.collect(program, layout, generics, source, uses, new Id<InstanceKey>(i), subject);
            }
        }
        this.select(program, layout, source);
        let moved = true;
        while (moved) {
            moved = false;
            for (let i: uint32 = 0; i < bodies; i += 1) {
                const subject = routineSubject(program, layout, new Id<InstanceKey>(i));
                if (subject.count !== 0 && layout.demand.body(i)) {
                    moved = this.calls(program, layout, source, new Id<InstanceKey>(i), subject) || moved;
                }
            }
        }
    }

    private collect(
        this: mut<Exposures>,
        program: Program,
        layout: Layout,
        generics: Generics,
        source: Definitions,
        uses: ValueUses,
        id: InstanceId,
        subject: Subject,
    ): void {
        const body = layout.selected.body(id.position, new Host());
        const owner = subject.owner;
        let marks = zeros(subject.count);
        for (let i: uint32 = 0; i < marks.count(); i += 1) {
            // The value of a static argument is written into the code. Only a generic class has its parameters in Mojo.
            const fixed = i < subject.offset && owner !== null && !genericClass(program, owner);
            if (fixed || program.types.kind(subject.actual(program, i)).same(kindStaticValue)) {
                marks.replace(i, 1);
            }
        }
        const receiver = body.signature.receiver;
        // A partly moved receiver has a slot for each field. The constructor fills the fields of its own object.
        let closed =
            body.canSuspend || (receiver !== null && parted(body.binding(receiver)) && !is<ConstructorBody>(body.form));
        const result = source.result(id);
        closed = closed || !generics.written(program, layout, result, body.signature.result.type, null);
        if (result !== null && (!body.signature.result.mode.owned() || recorded(program, result))) {
            shown(program, subject, result, body.signature.result.type, marks);
        }
        for (let i: uint32 = 0; i < rowCount(body.bindings) && !closed; i += 1) {
            const row = rowAt(body.bindings, i);
            const declared = row.declared;
            closed = !generics.written(program, layout, declared, row.type, null);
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
        for (let i: uint32 = 0; i < rowCount(body.signature.parameters) && !closed; i += 1) {
            const row = body.binding(rowAt(body.signature.parameters, i));
            // An optional loan as an input has no origin that Mojo finds for a number.
            if (row.declared !== null && !row.mode.owned() && onlyArm(program, row.declared) !== null) {
                exposed(program, row.declared, subject, marks, false);
            }
        }
        for (let i: uint32 = 0; i < body.expressionCount() && !closed; i += 1) {
            const ref = body.expressionRef(i);
            const row = body.expression(ref);
            const declared = row.reachable ? source.expression(id, ref) : null;
            if (declared === null || !program.types.at(declared).open) {
                continue;
            }
            closed = !generics.written(program, layout, declared, row.type, null);
            // A number has no move of its own: its copy is the move of every other type.
            const gives = uses.given.lookup(id.position, ref.position);
            const moves = gives !== null && (gives === 1 || (gives === 2 && plainType(program, row.type)));
            if (!recorded(program, declared) && (moves || supplied(layout, body, ref))) {
                continue;
            }
            const use: uint32 = uses.formed.lookup(id.position, ref.position) ?? 0;
            const kind = program.types.kind(row.type);
            if (use === 1 || (use === 2 && !kind.same(kindString) && !scalar(kind))) {
                exposed(program, declared, subject, marks, false);
            } else {
                shown(program, subject, declared, row.type, marks);
            }
        }
        this.closed.replace(id.position, closed ? 1 : 0);
        for (let i: uint32 = 0; i < marks.count(); i += 1) {
            if (marks.at(i) !== 0) {
                this.marks.insert(id.position, i, 1);
            }
        }
    }

    // def hash[K](key: K): one body for each type, and nothing but the type decides which one.
    private select(this: mut<Exposures>, program: Program, layout: Layout, source: Definitions): void {
        let refused = zeros(program.instances());
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            const id = new Id<InstanceKey>(i);
            if (!layout.demand.body(i)) {
                continue;
            }
            const first = this.first(id).position;
            if (!this.separable(program, layout, source, id)) {
                refused.replace(first, 1);
                this.choosers.replace(first, 0);
            } else if (refused.at(first) === 0 && (this.at(id, 0) || this.refused(id))) {
                this.choosers.replace(first, 1);
            }
        }
    }

    private separable(program: Program, layout: Layout, source: Definitions, id: InstanceId): boolean {
        const subject = routineSubject(program, layout, id);
        const body = layout.selected.body(id.position, new Host());
        const result = source.result(id);
        const open = result !== null && program.types.at(result).open;
        if (
            subject.owner !== null ||
            subject.count !== 1 ||
            program.types.kind(subject.actual(program, 0)).same(kindStaticValue) ||
            body.canSuspend ||
            open ||
            !body.signature.result.mode.owned()
        ) {
            return false;
        }
        for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
            const row = body.binding(rowAt(body.signature.parameters, i));
            const declared = row.declared;
            if (
                declared === null ||
                !row.mode.read() ||
                subject.position(program, declared) === null ||
                !simple(program, row.type)
            ) {
                return false;
            }
        }
        return rowCount(body.signature.parameters) !== 0;
    }

    first(id: InstanceId): InstanceId {
        return new Id<InstanceKey>(this.firsts.at(id.position));
    }

    chosen(first: InstanceId): boolean {
        return this.choosers.at(first.position) !== 0;
    }
    asked(first: InstanceId): boolean {
        return this.choosers.at(first.position) === 2;
    }

    // An argument of a call has the bound that the callee asks for.
    private calls(
        this: mut<Exposures>,
        program: Program,
        layout: Layout,
        source: Definitions,
        id: InstanceId,
        subject: Subject,
    ): boolean {
        const body = layout.selected.body(id.position, new Host());
        let marks = zeros(subject.count);
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            const row = body.expression(ref);
            const target = row.reachable ? instanceTarget(row.kind) : null;
            const key = target === null ? null : source.call(id, ref);
            if (target === null || key === null) {
                continue;
            }
            const callee = routineSubject(program, layout, target);
            const inner = key.owner;
            const first = this.first(target);
            if (this.chosen(first) && subject.position(program, program.types.argument(key.actuals, 0)) !== null) {
                this.choosers.replace(first.position, 2);
                continue;
            }
            for (let j: uint32 = 0; j < callee.count; j += 1) {
                if (!this.at(target, j)) {
                    continue;
                }
                if (j >= callee.offset) {
                    exposed(program, program.types.argument(key.actuals, j - callee.offset), subject, marks, true);
                } else if (inner !== null) {
                    exposed(program, program.types.argument(inner, j), subject, marks, true);
                }
            }
        }
        let moved = false;
        for (let i: uint32 = 0; i < marks.count(); i += 1) {
            if (marks.at(i) !== 0 && this.marks.insert(id.position, i, 1) === null) {
                moved = true;
            }
        }
        return moved;
    }

    at(id: InstanceId, position: uint32): boolean {
        return this.marks.lookup(id.position, position) !== null;
    }

    refused(id: InstanceId): boolean {
        return this.closed.at(id.position) !== 0;
    }

    // Whether the body has the same text for every argument.
    none(program: Program, id: InstanceId): boolean {
        const application = program.instance(id).application;
        const owner = application.owner;
        const offset: uint32 = owner === null ? 0 : program.types.argumentCount(owner);
        const count = offset + application.actuals.count;
        for (let i: uint32 = 0; i < count; i += 1) {
            if (this.at(id, i)) {
                return false;
            }
        }
        return !this.refused(id);
    }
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
function held(program: Program, subject: Subject, declared: TypeId, type: TypeId, marks: mut<Uint32Vector>): void {
    const fields = fieldRun(program, type);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = program.field(program.at(fields, i));
        const source = program.types.argument(declared, i);
        if (field.content.read() && program.types.open(source)) {
            shown(program, subject, source, field.type, marks);
        } else {
            exposed(program, source, subject, marks, false);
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

export function instanceTarget(kind: ExpressionKind<Use, Invocation, Suspension>): InstanceId | null {
    if (!is<Call<Use, Invocation>>(kind)) {
        return null;
    }
    const target: borrow<Target> = kind.target.target;
    return is<Id<InstanceKey>>(target) ? target : null;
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
