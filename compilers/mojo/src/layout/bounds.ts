import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { is, move, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host } from "@program/targets/control/bodies";
import { kindNominal, kindStaticValue, kindUnion } from "@types/domains/domains";
import { type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { fieldRun } from "./class.js";
import type { Families } from "./definitions.js";
import { instanceTarget } from "./exposure.js";
import { genericClass, type Generics, openField } from "./generic.js";
import type { Layout } from "./layout.js";
import { plainType } from "./shape.js";
import { classSubject, routineSubject, type Subject } from "./subject.js";

// What Mojo may do with a value of this type: 0 only move it, 1 also end it, 3 also copy it without a word.
export function powers(program: Program, layout: Layout, type: TypeId): uint32 {
    return layout.releasing.requiresPlan(type) ? 0 : plainType(program, type) ? 3 : 1;
}

// Whether the type has a parameter somewhere inside it.
function composed(program: Program, type: TypeId): boolean {
    return program.types.open(type) && !is<Variable>(program.types.at(type).shape);
}

// What a generic class or function asks of its parameters. Each value moves, and a copy goes through copyany, so the only
// question is whether Mojo may end the value by itself.
export class Bounds {
    // By declaration: where its rows in `floors` start. One row for each argument, then one for each extra parameter.
    private readonly starts: Uint32Vector;
    private floors: Uint32Vector;
    // By representative and position: the body needs an end that Mojo plans.
    private ends: PairIndex;

    constructor(program: Program, layout: Layout, defined: Uint32Vector, generics: Generics) {
        const types = program.types.count();
        let starts = zeros(types);
        let floors = new Uint32Vector(0xffff_ffff);
        for (let i: uint32 = 0; i < types; i += 1) {
            const type = new Id<TypeRow>(i);
            if (defined.at(i) === 0 || !genericClass(program, type)) {
                continue;
            }
            const count = program.types.argumentCount(type);
            const extras = generics.extraCount(program, type);
            const owner = program.types.nominalOwner(type).position;
            if (starts.at(owner) === 0) {
                starts.replace(owner, floors.count() + 1);
                for (let j: uint32 = 0; j < count + extras; j += 1) {
                    floors.append(j < count ? 1 : 3);
                }
            }
            const start = starts.at(owner) - 1;
            for (let j: uint32 = 0; j < count; j += 1) {
                const argument = program.types.argument(type, j);
                if (!program.types.kind(argument).same(kindStaticValue)) {
                    const held = floors.at(start + j) & powers(program, layout, argument);
                    floors.replace(start + j, held);
                }
            }
            for (let j: uint32 = 0; j < extras; j += 1) {
                const field = program.field(program.at(fieldRun(program, type), generics.extraField(program, type, j)));
                const at = start + count + j;
                const held: uint32 = field.content.owned() ? powers(program, layout, field.type) : 3;
                const both = floors.at(at) & held;
                floors.replace(at, both);
            }
        }
        this.starts = move(starts);
        this.floors = move(floors);
        this.ends = new PairIndex();
    }

    has(program: Program, type: TypeId): boolean {
        return this.starts.at(program.types.nominalOwner(type).position) !== 0;
    }

    // Where the rows of a class start. An application with parameters of a declaration has no struct of its own, and the rows
    // of its class serve it.
    private start(program: Program, type: TypeId): uint32 {
        const nominal = program.types.kind(type).same(kindNominal);
        return nominal ? this.starts.at(program.types.nominalOwner(type).position) : 0;
    }

    floor(program: Program, type: TypeId, position: uint32): uint32 {
        const start = this.start(program, type);
        return start === 0 ? 0 : this.floors.at(start - 1 + position);
    }

    ended(first: InstanceId, position: uint32): boolean {
        return this.ends.lookup(first.position, position) !== null;
    }

    // The bodies follow the classes, and both follow the groups.
    settle(this: mut<Bounds>, program: Program, layout: Layout, families: Families): void {
        let moved = true;
        while (moved) {
            moved = false;
            for (let i: uint32 = 0; i < program.types.count(); i += 1) {
                const type = new Id<TypeRow>(i);
                if (
                    !genericClass(program, type) ||
                    !this.has(program, type) ||
                    !families.groups.layout(type).same(type)
                ) {
                    continue;
                }
                const subject = classSubject(program, type);
                for (let j: uint32 = 0; j < fieldRun(program, type).count; j += 1) {
                    const declared = openField(program, families.source, type, j);
                    moved = this.lowered(program, families.generics, subject, declared) || moved;
                }
            }
            for (let i: uint32 = 0; i < program.instances(); i += 1) {
                const id = new Id<InstanceKey>(i);
                if (!families.member(id) || !families.groups.routine(id).same(id)) {
                    continue;
                }
                const subject = routineSubject(program, layout, id);
                const body = layout.selected.body(i, new Host());
                moved = this.lowered(program, families.generics, subject, families.source.result(id)) || moved;
                for (let j: uint32 = 0; j < rowCount(body.bindings); j += 1) {
                    const declared = rowAt(body.bindings, j).declared;
                    moved = this.lowered(program, families.generics, subject, declared) || moved;
                }
                for (let j: uint32 = 0; j < body.expressionCount(); j += 1) {
                    const ref = body.expressionRef(j);
                    const declared = body.expression(ref).reachable ? families.source.expression(id, ref) : null;
                    moved = this.lowered(program, families.generics, subject, declared) || moved;
                }
            }
        }
        this.finish(program, layout, families);
    }

    // A class that stands in another with its parameter asks no more of it than that class does.
    private lowered(
        this: mut<Bounds>,
        program: Program,
        generics: Generics,
        subject: Subject,
        type: TypeId | null,
    ): boolean {
        const owner = subject.owner;
        if (type === null || owner === null || !composed(program, type)) {
            return false;
        }
        let moved = false;
        const union = program.types.kind(type).same(kindUnion);
        const count = union ? program.types.memberCount(type) : program.types.argumentCount(type);
        const start = this.start(program, type);
        for (let i: uint32 = 0; i < count; i += 1) {
            const inside = union ? program.types.member(type, i) : program.types.argument(type, i);
            for (let j: uint32 = 0; start !== 0 && j < subject.offset; j += 1) {
                const low = this.floors.at(start - 1 + i) !== 0 && this.floor(program, owner, j) === 0;
                if (low && subject.owns(program, generics, inside, j)) {
                    this.floors.replace(start - 1 + i, 0);
                    moved = true;
                }
            }
            moved = this.lowered(program, generics, subject, inside) || moved;
        }
        return moved;
    }

    // A body is written from the applications that use it. Without a planned end among them it has an owned value and no
    // end for it, so it names what those applications have in common: where conforms_to(Self.V, Deinitable).
    private finish(this: mut<Bounds>, program: Program, layout: Layout, families: Families): void {
        let moved = true;
        while (moved) {
            moved = false;
            for (let i: uint32 = 0; i < program.instances(); i += 1) {
                const id = new Id<InstanceKey>(i);
                const member = families.member(id);
                if ((!member && !families.routine(id)) || !families.groups.routine(id).same(id)) {
                    continue;
                }
                const subject = routineSubject(program, layout, id);
                const owner = subject.owner;
                for (let j: uint32 = 0; j < subject.count; j += 1) {
                    const actual = subject.actual(program, j);
                    const known =
                        this.ended(id, j) ||
                        program.types.kind(actual).same(kindStaticValue) ||
                        layout.releasing.requiresPlan(actual) ||
                        (member && owner !== null && j < subject.offset && this.floor(program, owner, j) !== 0);
                    if (!known && this.needs(program, layout, families, subject, id, j)) {
                        this.ends.insert(i, j, 1);
                        moved = true;
                    }
                }
            }
        }
    }

    // Whether the body holds an owned value of this parameter, or hands the parameter to something that does.
    private needs(
        program: Program,
        layout: Layout,
        families: Families,
        subject: Subject,
        id: InstanceId,
        position: uint32,
    ): boolean {
        const body = layout.selected.body(id.position, new Host());
        for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
            const row = rowAt(body.bindings, i);
            const declared = row.declared;
            if (declared === null) {
                continue;
            }
            if (
                (row.mode.owned() && subject.owns(program, families.generics, declared, position)) ||
                this.asks(program, families.generics, subject, declared, position)
            ) {
                return true;
            }
        }
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            const row = body.expression(ref);
            const declared = row.reachable ? families.source.expression(id, ref) : null;
            if (declared !== null && this.asks(program, families.generics, subject, declared, position)) {
                return true;
            }
            const target = row.reachable ? instanceTarget(row.kind) : null;
            const key = target === null ? null : families.source.call(id, ref);
            if (target === null || key === null || (!families.member(target) && !families.routine(target))) {
                continue;
            }
            const first = families.groups.routine(target);
            const callee = routineSubject(program, layout, first);
            const inner = key.owner;
            for (let j: uint32 = 0; j < callee.count; j += 1) {
                if (!this.ended(first, j) || (j < callee.offset && inner === null)) {
                    continue;
                }
                const given =
                    j < callee.offset && inner !== null
                        ? program.types.argument(inner, j)
                        : program.types.argument(key.actuals, j - callee.offset);
                if (subject.owns(program, families.generics, given, position)) {
                    return true;
                }
            }
        }
        return false;
    }

    // Whether the type names a class with this parameter that asks for an end.
    private asks(program: Program, generics: Generics, subject: Subject, type: TypeId, position: uint32): boolean {
        if (!composed(program, type)) {
            return false;
        }
        const union = program.types.kind(type).same(kindUnion);
        const count = union ? program.types.memberCount(type) : program.types.argumentCount(type);
        for (let i: uint32 = 0; i < count; i += 1) {
            const inside = union ? program.types.member(type, i) : program.types.argument(type, i);
            const asking = this.start(program, type) !== 0 && this.floor(program, type, i) !== 0;
            if (
                (asking && subject.owns(program, generics, inside, position)) ||
                this.asks(program, generics, subject, inside, position)
            ) {
                return true;
            }
        }
        return false;
    }
}
