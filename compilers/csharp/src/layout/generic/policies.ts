import { carrierUnsafeCell } from "@types/rows/carrier";
import { type Routines } from "./routines.js";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import type { InstanceKey } from "@core/storage/key";
import { Compare, type ExpressionKind } from "@core/bodies/expressions";
import { type ExpressionRef, type BindingRef } from "@core/bodies/structure";
import type { Declaration } from "@names/declarations/declaration";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { optionalPayload } from "@program/types/type-contents";
import { Host, type Invocation, type SelectedBody } from "@program/targets/control/bodies";
import { EndRange, EndValue } from "@program/targets/control/cleanup";
import type { Suspension, Use } from "@program/targets/control/events";
import type { Definitions } from "@program/targets/definitions";
import { instanceTarget } from "@program/targets/parameters/dependence";
import { routineSubject, type Subject } from "@program/targets/parameters/subject";
import type { Selection } from "@program/targets/publication/select";
import { kindArray, kindList, kindUnion } from "@types/domains/domains";
import { Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { argumentsOf, openArm, openField } from "../application.js";
import { fieldRun, ownStruct, applied } from "../class.js";
import { Written } from "../scopes.js";

// Which parameters of a declaration have a policy: Map<K, V, KItems, VItems>. A parameter has one if a field stores its
// value, if a written body ends, copies or compares it, or if it goes to a declaration that has one at that position.
export class Policies {
    // By declaration and position: the number of the parameter.
    private rows: PairIndex;
    // By the number of the parameter and the member.
    private asked: PairIndex;
    // By closed type and the member.
    private supplied: PairIndex;
    // Every member that a body uses: zero for the equality, or the first application of a chosen function plus one.
    members: uint32[];

    constructor(program: Program, selected: Selection, source: Definitions, routines: Routines) {
        this.rows = new PairIndex();
        this.asked = new PairIndex();
        this.supplied = new PairIndex();
        this.members = [];
        // A parameter can reach its storage through another declaration, so repeat until nothing is new.
        let last: uint32 = 0xffff_ffff;
        while (this.rows.count() + this.asked.count() !== last) {
            last = this.rows.count() + this.asked.count();
            for (let i: uint32 = 0; i < program.types.count(); i += 1) {
                const type = new Id<TypeRow>(i);
                if (program.types.open(type)) {
                    continue;
                }
                if (ownStruct(program, type)) {
                    this.fields(program, source, type);
                } else if (program.types.kind(type).same(kindUnion) && optionalPayload(program, type) === null) {
                    this.arms(program, source, type);
                }
            }
            for (let i: uint32 = 0; i < program.instances(); i += 1) {
                if (selected.facts.index.body(i)) {
                    this.body(program, selected, source, routines, new Id<InstanceKey>(i));
                }
            }
        }
        this.supply(program, selected, source);
    }

    has(declaration: uint32, position: uint32): boolean {
        return this.rows.lookup(declaration, position) !== null;
    }

    // The members that a parameter asks of its policy.
    bounds(declaration: uint32, position: uint32): uint32[] {
        const row = this.rows.lookup(declaration, position);
        let result: uint32[] = [];
        for (const member of this.members) {
            if (row !== null && this.asked.lookup(row, member) !== null) {
                result.push(member);
            }
        }
        return move(result);
    }

    // The members that the one policy of a closed type has beside copy and end.
    extra(type: uint32): uint32[] {
        let result: uint32[] = [];
        for (const member of this.members) {
            if (this.supplied.lookup(type, member) !== null) {
                result.push(member);
            }
        }
        return move(result);
    }

    // A closed type has every member that one of its parameters asks for.
    private supply(this: mut<Policies>, program: Program, selected: Selection, source: Definitions): void {
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            for (const argument of argumentsOf(program, source, new Written(null, type, 0))) {
                for (const member of this.bounds(argument.declaration, argument.position)) {
                    this.supplied.insert(argument.actual.type.position, member, 1);
                }
            }
        }
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            const id = new Id<InstanceKey>(i);
            const declaration = program.rows.generic(id);
            if (declaration === null || !selected.facts.index.body(i)) {
                continue;
            }
            const subject = routineSubject(program, selected, id);
            for (let j = subject.offset; j < subject.count; j += 1) {
                for (const member of this.bounds(declaration.position, j - subject.offset)) {
                    this.supplied.insert(subject.actual(program, j).position, member, 1);
                }
            }
        }
    }

    private fields(this: mut<Policies>, program: Program, source: Definitions, type: TypeId): void {
        const fields = fieldRun(program, type);
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const declared = openField(program, source, type, i);
            const field = program.field(program.at(fields, i));
            const written = new Written(declared, field.type, 0);
            if (field.content.owned()) {
                this.stores(program, source, null, written);
            } else {
                this.names(program, source, null, written);
            }
        }
    }

    private arms(this: mut<Policies>, program: Program, source: Definitions, type: TypeId): void {
        for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
            const arm = program.types.member(type, i);
            this.stores(program, source, null, new Written(openArm(program, source, type, arm), arm, 0));
        }
    }

    private body(
        this: mut<Policies>,
        program: Program,
        selected: Selection,
        source: Definitions,
        routines: Routines,
        id: Id<InstanceKey>,
    ): void {
        const subject = routineSubject(program, selected, id);
        if (subject.count === 0) {
            return;
        }
        const body = selected.body(id.position, new Host());
        this.names(program, source, subject, new Written(source.result(id), body.signature.result.type, 0));
        for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
            const row = rowAt(body.bindings, i);
            this.names(program, source, subject, new Written(row.declared, row.type, 0));
        }
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            if (body.expression(ref).reachable) {
                this.names(program, source, subject, this.expression(source, body, id, ref));
            }
        }
        this.operations(program, source, subject, body, id);
        this.calls(program, selected, source, subject, body, id);
        if (routines.open(id.position)) {
            this.choices(program, source, routines, subject, body, id);
        }
    }

    private expression(source: Definitions, body: SelectedBody, id: Id<InstanceKey>, ref: ExpressionRef): Written {
        return new Written(source.expression(id, ref), body.expression(ref).type, 0);
    }

    // The values that the body itself ends, copies or compares.
    private operations(
        this: mut<Policies>,
        program: Program,
        source: Definitions,
        subject: Subject,
        body: SelectedBody,
        id: Id<InstanceKey>,
    ): void {
        const sites = source.operations(id);
        for (let i: uint32 = 0; i < rowCount(sites.ends); i += 1) {
            const end = rowAt(sites.ends, i);
            let root: BindingRef | null = null;
            if (is<EndValue>(end)) {
                const start = end.value.root;
                root = is<BindingRef>(start) ? start : null;
            } else if (is<EndRange>(end)) {
                root = end.source;
            }
            if (root !== null) {
                const row = body.binding(root);
                this.stores(program, source, subject, new Written(row.declared, row.type, 0));
            }
        }
        for (let i: uint32 = 0; i < rowCount(sites.copies); i += 1) {
            this.stores(program, source, subject, this.expression(source, body, id, rowAt(sites.copies, i)));
        }
    }

    // The comparisons, the chosen functions and the functions of an interface in a body with parameters.
    private choices(
        this: mut<Policies>,
        program: Program,
        source: Definitions,
        routines: Routines,
        subject: Subject,
        body: SelectedBody,
        id: Id<InstanceKey>,
    ): void {
        const sites = source.operations(id);
        for (let i: uint32 = 0; i < rowCount(sites.comparisons); i += 1) {
            const left = compared(body, rowAt(sites.comparisons, i));
            const declared = left === null ? null : source.expression(id, left);
            if (declared !== null) {
                this.member(program, subject, declared, 0);
            }
        }
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            const key = body.expression(ref).reachable ? routines.requirement(program, source, id, ref) : null;
            if (key !== null) {
                this.member(program, subject, key.owner, routines.member(program, key));
            }
        }
        for (let i: uint32 = 0; i < rowCount(sites.calls); i += 1) {
            const ref = rowAt(sites.calls, i);
            const target = instanceTarget(body.expression(ref).kind);
            const key = target === null ? null : source.call(id, ref);
            const first = target === null ? null : routines.chosen(target);
            if (key !== null && first !== null) {
                this.member(program, subject, program.types.argument(key.actuals, 0), first.position + 1);
            }
        }
    }

    private member(this: mut<Policies>, program: Program, subject: Subject | null, type: TypeId, member: uint32): void {
        const shape = program.types.at(type).shape;
        if (is<Variable>(shape)) {
            const row = this.demand(program, subject, type, shape);
            if (row !== null) {
                this.ask(row, member);
            }
        } else if (program.types.open(type)) {
            throw new Error("A policy member for a type that contains a parameter");
        }
    }

    private ask(this: mut<Policies>, row: uint32, member: uint32): void {
        this.asked.insert(row, member, 1);
        for (const known of this.members) {
            if (known === member) {
                return;
            }
        }
        this.members.push(member);
    }

    private calls(
        this: mut<Policies>,
        program: Program,
        selected: Selection,
        source: Definitions,
        subject: Subject,
        body: SelectedBody,
        id: Id<InstanceKey>,
    ): void {
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            const row = body.expression(ref);
            const target = row.reachable ? instanceTarget(row.kind) : null;
            const key = target === null ? null : source.call(id, ref);
            if (target === null || key === null) {
                continue;
            }
            const closed = program.instance(target).application;
            const inner = key.owner;
            const owner = closed.owner;
            if (owner !== null) {
                this.names(program, source, subject, new Written(inner, owner, 0));
            }
            const callee = program.rows.generic(target);
            const own = routineSubject(program, selected, target);
            for (let j: uint32 = own.offset; callee !== null && j < own.count; j += 1) {
                const at = j - own.offset;
                if (this.has(callee.position, at)) {
                    const actual = program.types.argument(key.actuals, at);
                    this.stores(program, source, subject, new Written(actual, program.at(closed.actuals, at), 0));
                    for (const member of this.bounds(callee.position, at)) {
                        this.member(program, subject, actual, member);
                    }
                }
            }
        }
    }

    // A value of this type is stored, ended, copied or compared.
    private stores(
        this: mut<Policies>,
        program: Program,
        source: Definitions,
        subject: Subject | null,
        written: Written,
    ): void {
        const declared = written.declared;
        if (declared === null || !program.types.open(declared)) {
            return;
        }
        const shape = program.types.at(declared).shape;
        if (is<Variable>(shape)) {
            this.demand(program, subject, declared, shape);
            return;
        }
        const payload = payloadOf(program, written);
        if (payload !== null) {
            this.stores(program, source, subject, payload);
            return;
        }
        this.names(program, source, subject, written);
    }

    // The name of a type contains the policies of its elements: ListBlock<K, KItems>, Row<K, V, KItems>.
    private names(
        this: mut<Policies>,
        program: Program,
        source: Definitions,
        subject: Subject | null,
        written: Written,
    ): void {
        const declared = written.declared;
        if (declared === null || !program.types.open(declared) || is<Variable>(program.types.at(declared).shape)) {
            return;
        }
        const payload = payloadOf(program, written);
        if (payload !== null) {
            this.names(program, source, subject, payload);
            return;
        }
        const use = argumentsOf(program, source, written);
        if (use.len() !== 0) {
            for (const argument of use) {
                if (this.has(argument.declaration, argument.position)) {
                    this.stores(program, source, subject, argument.actual);
                    const open = argument.actual.declared;
                    for (const member of this.bounds(argument.declaration, argument.position)) {
                        if (open !== null) {
                            this.member(program, subject, open, member);
                        }
                    }
                } else {
                    this.names(program, source, subject, argument.actual);
                }
            }
            return;
        }
        if (!applied(program, declared)) {
            return;
        }
        const kind = program.types.kind(declared);
        if (kind.same(kindUnion) || !kind.same(program.types.kind(written.type))) {
            return;
        }
        const carrier = program.types.carrier(written.type);
        const cell = carrier !== null && carrierUnsafeCell.same(carrier.kind);
        const keeps = cell || kind.same(kindList) || kind.same(kindArray);
        for (let i: uint32 = 0; i < program.types.argumentCount(declared); i += 1) {
            const open = program.types.argument(declared, i);
            const part = new Written(open, program.types.argument(written.type, i), 0);
            if (keeps && i === 0) {
                this.stores(program, source, subject, part);
            } else {
                this.names(program, source, subject, part);
            }
        }
    }

    // get<U>(this: Map<K, U>) names the parameter V of the class as U, so the class gets the policy.
    private demand(
        this: mut<Policies>,
        program: Program,
        subject: Subject | null,
        type: TypeId,
        shape: Variable,
    ): uint32 | null {
        if (shape.asked) {
            return null;
        }
        const owner = subject === null ? null : subject.owner;
        const position = subject === null ? null : subject.position(program, type);
        const next = this.rows.count();
        if (subject !== null && owner !== null && position !== null && position < subject.offset) {
            return this.rows.insert(program.types.nominalOwner(owner).position, position, next) ?? next;
        }
        return this.rows.insert(shape.declaration.position, shape.position, next) ?? next;
    }
}

// The V of `V | null`. Where V itself can be null, its closed type is the whole union.
export function payloadOf(program: Program, written: Written): Written | null {
    const closed = optionalPayload(program, written.type);
    const declared = written.declared;
    if (declared === null || !program.types.open(declared)) {
        return closed === null ? null : written.closed(closed);
    }
    const open = optionalPayload(program, declared);
    if (open === null) {
        return null;
    }
    return new Written(open, closed ?? written.type, written.scope);
}

function compared(body: SelectedBody, ref: ExpressionRef): ExpressionRef | null {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(ref).kind;
    return is<Compare<Use>>(kind) ? kind.left.expression : null;
}
