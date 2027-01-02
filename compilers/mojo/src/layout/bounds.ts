import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host, type Target, type Invocation } from "@program/targets/control/bodies";
import type { Use, Suspension } from "@program/targets/control/events";
import { Call, type ExpressionKind } from "@core/bodies/expressions";
import { MachineTarget, ListAction, listClear } from "@core/operations/machine";
import { kindList, kindNominal, kindRecord, kindStaticValue, kindUnion } from "@types/domains/domains";
import { type TypeId, type TypeRow } from "@types/rows/type-rows";
import { fieldRun, genericClass, openField } from "./class.js";
import { instanceTarget } from "@program/targets/parameters/dependence";
import { classSubject, routineSubject, type Subject } from "@program/targets/parameters/subject";
import { type Generics } from "./generic.js";
import type { Layout } from "./layout.js";
import { plainType } from "./shape.js";
import { onlyArm } from "./union.js";
import { IdList } from "@base/identity/list";
import type { Definitions, Representatives } from "@program/targets/definitions";

// What Mojo may do with a value of this type: 0 only move it, 1 also end it, 3 also copy it without a word.
export function powers(program: Program, layout: Layout, type: TypeId): uint32 {
    return layout.releasing.requiresPlan(type) ? 0 : plainType(program, type) ? 3 : 1;
}

// Whether the type has a parameter somewhere inside it.
function composed(program: Program, type: TypeId): boolean {
    return program.types.open(type) && (program.types.applied(type) || program.types.kind(type).same(kindUnion));
}

// The arguments of a class or a record, or the alternatives of a union, as the declaration writes them and as they are.
export class BoundInputs {
    readonly source: borrow<Definitions, source>;
    readonly generics: borrow<Generics, generics>;
    readonly groups: borrow<Representatives, groups>;
    readonly members: borrow<Uint32Vector, members>;
    readonly opened: borrow<Uint32Vector, opened>;

    constructor(
        source: Definitions,
        generics: Generics,
        groups: Representatives,
        members: Uint32Vector,
        opened: Uint32Vector,
    ) {
        this.source = source;
        this.generics = generics;
        this.groups = groups;
        this.members = members;
        this.opened = opened;
    }
}

export function memberBody(members: Uint32Vector, id: InstanceId): boolean {
    return members.at(id.position) !== 0;
}

export function openBody(opened: Uint32Vector, groups: Representatives, id: InstanceId): boolean {
    return opened.at(groups.routine(id).position) !== 0;
}

// The native list operation ends its elements in place. A planned release drains the list instead.
function cleared(
    program: Program,
    layout: Layout,
    source: Definitions,
    id: InstanceId,
    kind: ExpressionKind<Use, Invocation, Suspension>,
): TypeId | null {
    if (!is<Call<Use, Invocation>>(kind)) {
        return null;
    }
    const target: borrow<Target> = kind.target.target;
    if (!is<MachineTarget>(target)) {
        return null;
    }
    const operation = target.operation;
    if (!is<ListAction>(operation) || !listClear.same(operation.action)) {
        return null;
    }
    const first = rowAt(kind.inputs, 0).expression;
    const actual = layout.selected.body(id.position, new Host()).expression(first).type;
    const element = program.types.argument(actual, 0);
    if (layout.releasing.has(element)) {
        return null;
    }
    const declared = source.expression(id, first);
    return declared === null || !program.types.kind(declared).same(kindList)
        ? null
        : program.types.argument(declared, 0);
}

class Demand implements ImplicitlyCopyable {
    readonly subject: Subject;
    readonly position: uint32;
    constructor(subject: Subject, position: uint32) {
        this.subject = subject;
        this.position = position;
    }
}

class Parts {
    private readonly inside: IdList<TypeRow>;
    private readonly closed: IdList<TypeRow>;

    constructor(program: Program, source: Definitions, declared: TypeId, actual: TypeId) {
        let inside = new IdList<TypeRow>();
        let closed = new IdList<TypeRow>();
        const kind = program.types.kind(declared);
        const family = kind.same(kindRecord) ? source.record(actual) : null;
        const arm = onlyArm(program, declared);
        const given = arm === null ? null : onlyArm(program, actual);
        if (family !== null) {
            for (let i: uint32 = 0; i < rowCount(family.parameters); i += 1) {
                inside.append(family.argument(declared, i) ?? actual);
                closed.append(family.argument(actual, i) ?? actual);
            }
        } else if (arm !== null && given !== null) {
            inside.append(arm);
            closed.append(given);
        } else if (!kind.same(kindUnion) && !kind.same(kindRecord) && program.types.applied(actual)) {
            const count = program.types.argumentCount(declared);
            for (let i: uint32 = 0; i < count && count === program.types.argumentCount(actual); i += 1) {
                inside.append(program.types.argument(declared, i));
                closed.append(program.types.argument(actual, i));
            }
        }
        this.inside = move(inside);
        this.closed = move(closed);
    }

    count(): uint32 {
        return this.inside.count();
    }
    declared(position: uint32): TypeId {
        return this.inside.at(position);
    }
    actual(position: uint32): TypeId {
        return this.closed.at(position);
    }
}

// Whether the record owns a value of this parameter of its declaration.
export function recordOwns(
    program: Program,
    generics: Generics,
    source: Definitions,
    type: TypeId,
    position: uint32,
): boolean {
    const family = source.record(type);
    if (family === null) {
        return false;
    }
    const variable = rowAt(family.parameters, position).type;
    const fields = fieldRun(program, type);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const declared = openField(program, source, type, i);
        const owned = program.field(program.at(fields, i)).content.owned();
        if (owned && declared !== null && generics.ownsVariable(program, declared, variable)) {
            return true;
        }
    }
    return false;
}

// What a generic class or function asks of its parameters. Each value moves, and a copy goes through copyany, so the only
// question is whether Mojo may end the value by itself.
export class Bounds {
    // By declaration: where its rows in `floors` start. One row for each argument, then one for each extra parameter.
    private starts: Uint32Vector;
    private floors: Uint32Vector;
    // By representative and position: the body needs an end that Mojo plans.
    private ends: PairIndex;

    constructor(program: Program, layout: Layout, defined: Uint32Vector, generics: Generics, source: Definitions) {
        const types = program.types.count();
        this.starts = zeros(types);
        this.floors = new Uint32Vector(0xffff_ffff);
        this.ends = new PairIndex();
        for (let i: uint32 = 0; i < types; i += 1) {
            const type = new Id<TypeRow>(i);
            if (defined.at(i) === 0) {
                continue;
            }
            if (genericClass(program, type)) {
                this.collect(program, layout, generics, type);
            } else if (program.types.kind(type).same(kindRecord)) {
                this.record(program, layout, generics, source, type);
            }
        }
    }

    // Where the rows of the declaration start. The first application adds them.
    private open(this: mut<Bounds>, home: uint32, count: uint32, extras: uint32): uint32 {
        if (this.starts.at(home) === 0) {
            this.starts.replace(home, this.floors.count() + 1);
            for (let j: uint32 = 0; j < count + extras; j += 1) {
                this.floors.append(j < count ? 1 : 3);
            }
        }
        return this.starts.at(home) - 1;
    }

    private lower(this: mut<Bounds>, at: uint32, powers: uint32): void {
        const held = this.floors.at(at) & powers;
        this.floors.replace(at, held);
    }

    private collect(this: mut<Bounds>, program: Program, layout: Layout, generics: Generics, type: TypeId): void {
        const count = program.types.argumentCount(type);
        const extras = generics.extraCount(program, type);
        const start = this.open(program.types.nominalOwner(type).position, count, extras);
        for (let j: uint32 = 0; j < count; j += 1) {
            const argument = program.types.argument(type, j);
            if (!program.types.kind(argument).same(kindStaticValue)) {
                this.lower(start + j, powers(program, layout, argument));
            }
        }
        for (let j: uint32 = 0; j < extras; j += 1) {
            const field = program.field(program.at(fieldRun(program, type), generics.extraField(program, type, j)));
            this.lower(start + count + j, field.content.owned() ? powers(program, layout, field.type) : 3);
        }
    }

    // A record that only lends a value of the parameter never ends it.
    private record(
        this: mut<Bounds>,
        program: Program,
        layout: Layout,
        generics: Generics,
        source: Definitions,
        type: TypeId,
    ): void {
        const family = source.record(type);
        if (family === null) {
            return;
        }
        const start = this.open(family.pattern.position, rowCount(family.parameters), 0);
        for (let j: uint32 = 0; j < rowCount(family.parameters); j += 1) {
            const argument = family.argument(type, j);
            const kept = recordOwns(program, generics, source, type, j);
            this.lower(start + j, argument === null || !kept ? 0 : powers(program, layout, argument));
        }
    }

    // Where the rows of a class or a record start, or zero. An application with parameters has no struct of its own, and the
    // rows of its class serve it.
    private start(program: Program, source: Definitions, type: TypeId): uint32 {
        const kind = program.types.kind(type);
        if (kind.same(kindNominal)) {
            return this.starts.at(program.types.nominalOwner(type).position);
        }
        const family = kind.same(kindRecord) ? source.record(type) : null;
        return family === null ? 0 : this.starts.at(family.pattern.position);
    }

    has(program: Program, source: Definitions, type: TypeId): boolean {
        return this.start(program, source, type) !== 0;
    }

    floor(program: Program, source: Definitions, type: TypeId, position: uint32): uint32 {
        const start = this.start(program, source, type);
        return start === 0 ? 0 : this.floors.at(start - 1 + position);
    }

    ended(first: InstanceId, position: uint32): boolean {
        return this.ends.lookup(first.position, position) !== null;
    }

    // The bodies follow the classes, and both follow the groups.
    settle(this: mut<Bounds>, program: Program, layout: Layout, families: BoundInputs): void {
        const source: borrow<Definitions> = families.source;
        let moved = true;
        while (moved) {
            moved = false;
            for (let i: uint32 = 0; i < program.types.count(); i += 1) {
                const type = new Id<TypeRow>(i);
                if (
                    !genericClass(program, type) ||
                    !this.has(program, source, type) ||
                    !families.groups.layout(type).same(type)
                ) {
                    continue;
                }
                const subject = classSubject(program, type);
                const fields = fieldRun(program, type);
                for (let j: uint32 = 0; j < fields.count; j += 1) {
                    const declared = openField(program, source, type, j);
                    const actual = program.field(program.at(fields, j)).type;
                    moved = this.lowered(program, families, subject, declared, actual) || moved;
                }
            }
            for (let i: uint32 = 0; i < program.instances(); i += 1) {
                const id = new Id<InstanceKey>(i);
                if (!memberBody(families.members, id) || !families.groups.routine(id).same(id)) {
                    continue;
                }
                const subject = routineSubject(program, layout.selected, id);
                const body = layout.selected.body(i, new Host());
                const result = source.result(id);
                moved = this.lowered(program, families, subject, result, body.signature.result.type) || moved;
                for (let j: uint32 = 0; j < rowCount(body.bindings); j += 1) {
                    const row = rowAt(body.bindings, j);
                    moved = this.lowered(program, families, subject, row.declared, row.type) || moved;
                }
                for (let j: uint32 = 0; j < body.expressionCount(); j += 1) {
                    const ref = body.expressionRef(j);
                    const row = body.expression(ref);
                    const declared = row.reachable ? source.expression(id, ref) : null;
                    moved = this.lowered(program, families, subject, declared, row.type) || moved;
                }
            }
        }
        this.finish(program, layout, families);
    }

    // A class that stands in another with its parameter asks no more of it than that class does.
    private lowered(
        this: mut<Bounds>,
        program: Program,
        families: BoundInputs,
        subject: Subject,
        type: TypeId | null,
        actual: TypeId,
    ): boolean {
        const owner = subject.owner;
        if (type === null || owner === null || !composed(program, type)) {
            return false;
        }
        const source: borrow<Definitions> = families.source;
        const parts = new Parts(program, source, type, actual);
        const start = this.start(program, source, actual);
        let moved = false;
        for (let i: uint32 = 0; i < parts.count(); i += 1) {
            const inside = parts.declared(i);
            for (let j: uint32 = 0; start !== 0 && j < subject.offset; j += 1) {
                const low = this.floors.at(start - 1 + i) !== 0 && this.floor(program, source, owner, j) === 0;
                if (low && families.generics.ownsPosition(program, subject, inside, j)) {
                    this.floors.replace(start - 1 + i, 0);
                    moved = true;
                }
            }
            moved = this.lowered(program, families, subject, inside, parts.actual(i)) || moved;
        }
        return moved;
    }

    // A body is written from the applications that use it. Without a planned end among them it has an owned value and no
    // end for it, so it names what those applications have in common: where conforms_to(Self.V, Deinitable).
    private finish(this: mut<Bounds>, program: Program, layout: Layout, families: BoundInputs): void {
        let moved = true;
        while (moved) {
            moved = false;
            for (let i: uint32 = 0; i < program.instances(); i += 1) {
                const id = new Id<InstanceKey>(i);
                const member = memberBody(families.members, id);
                if (
                    (!member && !openBody(families.opened, families.groups, id)) ||
                    !families.groups.routine(id).same(id)
                ) {
                    continue;
                }
                const subject = routineSubject(program, layout.selected, id);
                const owner = subject.owner;
                for (let j: uint32 = 0; j < subject.count; j += 1) {
                    const actual = subject.actual(program, j);
                    const known =
                        this.ended(id, j) ||
                        program.types.kind(actual).same(kindStaticValue) ||
                        layout.releasing.requiresPlan(actual) ||
                        (member &&
                            owner !== null &&
                            j < subject.offset &&
                            this.floor(program, families.source, owner, j) !== 0);
                    if (!known && this.needs(program, layout, families, new Demand(subject, j), id)) {
                        this.ends.insert(i, j, 1);
                        moved = true;
                    }
                }
            }
        }
    }

    // Whether the body holds an owned value of this parameter, or hands the parameter to something that does.
    private needs(program: Program, layout: Layout, families: BoundInputs, demand: Demand, id: InstanceId): boolean {
        const subject = demand.subject;
        const position = demand.position;
        const body = layout.selected.body(id.position, new Host());
        for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
            const row = rowAt(body.bindings, i);
            const declared = row.declared;
            if (declared === null) {
                continue;
            }
            if (
                (row.mode.owned() && families.generics.ownsPosition(program, subject, declared, position)) ||
                this.asks(program, families, demand, declared, row.type)
            ) {
                return true;
            }
        }
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            const row = body.expression(ref);
            const declared = row.reachable ? families.source.expression(id, ref) : null;
            if (declared !== null && this.asks(program, families, demand, declared, row.type)) {
                return true;
            }
            const element = row.reachable ? cleared(program, layout, families.source, id, row.kind) : null;
            if (element !== null && families.generics.ownsPosition(program, subject, element, position)) {
                return true;
            }
            const target = row.reachable ? instanceTarget(row.kind) : null;
            const key = target === null ? null : families.source.call(id, ref);
            if (
                target === null ||
                key === null ||
                (!memberBody(families.members, target) && !openBody(families.opened, families.groups, target))
            ) {
                continue;
            }
            const first = families.groups.routine(target);
            const callee = routineSubject(program, layout.selected, first);
            const inner = key.owner;
            for (let j: uint32 = 0; j < callee.count; j += 1) {
                if (!this.ended(first, j) || (j < callee.offset && inner === null)) {
                    continue;
                }
                const given =
                    j < callee.offset && inner !== null
                        ? program.types.argument(inner, j)
                        : program.types.argument(key.actuals, j - callee.offset);
                if (families.generics.ownsPosition(program, subject, given, position)) {
                    return true;
                }
            }
        }
        return false;
    }

    // Whether the type names a class with this parameter that asks for an end.
    private asks(program: Program, families: BoundInputs, demand: Demand, type: TypeId, actual: TypeId): boolean {
        const subject = demand.subject;
        const position = demand.position;
        if (!composed(program, type)) {
            return false;
        }
        const parts = new Parts(program, families.source, type, actual);
        for (let i: uint32 = 0; i < parts.count(); i += 1) {
            const inside = parts.declared(i);
            const asking = this.floor(program, families.source, actual, i) !== 0;
            if (
                (asking && families.generics.ownsPosition(program, subject, inside, position)) ||
                this.asks(program, families, demand, inside, parts.actual(i))
            ) {
                return true;
            }
        }
        return false;
    }
}
