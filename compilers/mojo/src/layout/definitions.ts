import { Contracts, available } from "./contracts.js";

import { intrinsicCopyable, intrinsicImplicitlyCopyable, intrinsicMovable } from "../tree/intrinsic.js";
import type { Intrinsic } from "../tree/intrinsic.js";
import { absence, onlyArm, shaped, tagged } from "./union.js";
import { plainType } from "./shape.js";
import { kindRecord, kindStaticValue, kindString, kindUnion } from "@types/domains/domains";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { ConstructorBody, Host } from "@program/targets/control/bodies";
import { Definitions, type Representatives } from "@program/targets/definitions";
import type { SharedShape } from "@program/targets/families";
import { ClassType, type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { fieldRun } from "./class.js";
import { Exposures, genericOwner } from "./exposure.js";
import { genericClass, Generics, openField } from "./generic.js";
import type { Layout } from "./layout.js";
import { loanForm, loanPointer, loanValue, loanMaybe } from "./loan.js";

function layoutCounts(groups: Representatives, count: uint32): Uint32Vector {
    let sizes = zeros(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        const first = groups.layout(new Id<TypeRow>(i)).position;
        const size = sizes.at(first);
        sizes.replace(first, size + 1);
    }
    return move(sizes);
}
function routineCounts(groups: Representatives, count: uint32): Uint32Vector {
    let sizes = zeros(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        const first = groups.routine(new Id<InstanceKey>(i)).position;
        const size = sizes.at(first);
        sizes.replace(first, size + 1);
    }
    return move(sizes);
}

// A chain through the applications of each routine, which starts at its representative.
function members(groups: Representatives, count: uint32): Uint32Vector {
    let following = zeros(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        const first = groups.routine(new Id<InstanceKey>(i)).position;
        if (first !== i) {
            const old = following.at(first);
            following.replace(i, old);
            following.replace(first, i + 1);
        }
    }
    return move(following);
}

// Whether the bound of this argument would have to offer a copy.
function copying(program: Program, layout: Layout, type: TypeId): boolean {
    return !layout.releasing.requiresPlan(type) && !plainType(program, type) && layout.copyable(program, type);
}

// Refine matching positions by the native passing form and the release that a definition needs.
class Paths {
    private index: PairIndex;

    constructor() {
        this.index = new PairIndex();
    }

    // Zero starts a sequence. An unsupported representation gets its own key.
    step(this: mut<Paths>, previous: uint32, part: uint32): uint32 {
        const next = this.index.count() + 1;
        return this.index.insert(previous, part, next) ?? next;
    }

    argument(this: mut<Paths>, program: Program, layout: Layout, previous: uint32, type: TypeId): uint32 {
        if (
            layout.reads(type) ||
            layout.changes(type) ||
            program.types.at(type).open ||
            program.types.kind(type).same(kindStaticValue)
        ) {
            return 0;
        }
        const form = loanForm(program, type, false);
        const passing: uint32 = program.types.kind(type).same(kindString)
            ? 1
            : form.same(loanPointer)
              ? 2
              : form.same(loanValue)
                ? 3
                : form.same(loanMaybe)
                  ? 4
                  : 5;
        const key = this.step(previous, passing);
        if (layout.releasing.requiresPlan(type)) {
            // A release by steps or with an executor has no method, so no bound gives it to a shared definition.
            if (layout.standaloneEnd(program, type)) {
                return this.step(key, layout.releasing.throws(type) ? 4 : 3);
            }
            const own = this.step(key, 5);
            return this.step(own, type.position + 1);
        }
        return this.step(key, plainType(program, type) ? 1 : 2);
    }
}

// Keep the binder of the selected open union. If its formal arguments cannot
// all be recovered, only complete arms can be parameters for this family.
function payloadBinders(program: Program, source: Definitions, sizes: Uint32Vector): Uint32Vector {
    let arms = zeros(program.types.count());
    for (let i: uint32 = 0; i < arms.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        const first = source.groups.layout(type).position;
        if (sizes.at(first) < 2 || arms.at(first) !== 0 || !tagged(program, type)) {
            continue;
        }
        const family = source.union(type);
        if (family === null) {
            continue;
        }
        if (rowCount(family.parameters) === 0) {
            arms.replace(first, 1);
        }
        for (let j: uint32 = 0; j < rowCount(family.parameters); j += 1) {
            if (family.argument(type, j) === null) {
                arms.replace(first, 1);
                break;
            }
        }
    }
    return move(arms);
}

function shapeOf(source: Definitions, type: TypeId): origins<SharedShape | null, source> {
    return source.union(type) ?? source.record(type);
}

class Payloads {
    readonly program: borrow<Program, program>;
    private readonly arms: Uint32Vector;

    constructor(program: Program, source: Definitions, sizes: Uint32Vector) {
        this.program = program;
        this.arms = payloadBinders(program, source, sizes);
    }

    byArm(source: Definitions, type: TypeId): boolean {
        return this.arms.at(source.groups.layout(type).position) !== 0;
    }

    count(source: Definitions, type: TypeId): uint32 {
        const family = shapeOf(source, type);
        if (family === null) {
            throw new Error("A common union or record needs an open definition");
        }
        return this.byArm(source, type) ? this.program.types.memberCount(family.pattern) : rowCount(family.parameters);
    }

    argument(source: Definitions, type: TypeId, image: TypeId, position: uint32): TypeId {
        const family = shapeOf(source, type);
        if (family !== null) {
            const actual = this.byArm(source, type)
                ? source.arm(image, this.program.types.member(family.pattern, position))
                : family.argument(image, position);
            if (actual !== null) {
                return actual;
            }
        }
        throw new Error("A common union or record needs a corresponding argument");
    }

    key(layout: Layout, generics: Generics, paths: mut<Paths>, type: TypeId, source: Definitions): uint32 {
        const family = source.union(type);
        const program: borrow<Program> = this.program;
        if (
            family === null ||
            layout.reads(type) ||
            layout.changes(type) ||
            layout.releasing.requiresPlan(type) ||
            program.packed(type) !== null
        ) {
            return 0;
        }
        let key = paths.step(0, program.implicit(type) ? 1 : 2);
        key = paths.step(key, layout.releasing.has(type) ? 1 : 2);
        for (let i: uint32 = 0; i < program.types.memberCount(family.pattern); i += 1) {
            const member = program.types.member(family.pattern, i);
            const arm = source.arm(type, member);
            if (arm === null || layout.boxes.has(arm)) {
                return 0;
            }
            if (absence(program, arm)) {
                continue;
            }
            if (!this.byArm(source, type) && !generics.written(program, layout, member, arm, source)) {
                return 0;
            }
            key = paths.step(key, program.implicit(arm) ? 1 : 2);
            key = paths.step(key, loanForm(program, arm, false).whole ? 1 : 2);
        }
        const count = this.count(source, type);
        for (let i: uint32 = 0; i < count; i += 1) {
            const actual = this.argument(source, type, type, i);
            if (absence(program, actual)) {
                continue;
            }
            key = paths.argument(program, layout, key, actual);
            if (key === 0) {
                return 0;
            }
            key = paths.step(key, copying(program, layout, actual) ? 1 : 2);
        }
        return key;
    }
}

function layoutKey(
    program: Program,
    layout: Layout,
    generics: Generics,
    paths: mut<Paths>,
    type: TypeId,
    source: Definitions,
): uint32 {
    const arm = onlyArm(program, type);
    if (arm !== null) {
        if (layout.boxes.has(arm)) {
            return 0;
        }
        const text = program.types.kind(arm).same(kindString);
        const form = loanForm(program, arm, false);
        const optional = paths.step(0, text ? 1 : form.whole ? 2 : 3);
        return paths.argument(program, layout, optional, arm);
    }
    const family = program.types.kind(type).same(kindRecord) ? source.record(type) : null;
    if (family === null || program.packed(type) !== null || layout.selected.facts.names.alias(type) !== null) {
        return 0;
    }
    const fields = fieldRun(program, type);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = program.field(program.at(fields, i));
        const declared = openField(program, source, type, i);
        if (!generics.written(program, layout, declared, field.type, source)) {
            return 0;
        }
    }
    let key = paths.step(0, layout.reads(type) ? 1 : 2);
    key = paths.step(key, layout.erasesChanges(type) ? 3 : layout.changes(type) ? 1 : 2);
    key = paths.step(key, layout.releaseLooped(type) ? 1 : 2);
    for (let i: uint32 = 0; i < rowCount(family.parameters); i += 1) {
        const actual = family.argument(type, i);
        if (actual === null || program.types.at(actual).open || program.types.kind(actual).same(kindStaticValue)) {
            return 0;
        }
    }
    return key;
}

function routineKey(
    program: Program,
    layout: Layout,
    generics: Generics,
    exposures: Exposures,
    paths: mut<Paths>,
    id: InstanceId,
    source: Definitions,
): uint32 {
    const body = layout.selected.body(id.position, new Host());
    const owner = body.definition.owner;
    const count = rowCount(body.definition.actuals);
    if (owner === null && count === 0) {
        return 0;
    }
    if (owner !== null && count !== 0 && is<ConstructorBody>(body.form)) {
        return 0;
    }
    const generic = genericOwner(program, id.position);
    if (generic !== null && exposures.refused(id)) {
        return 0;
    }
    if (!generics.written(program, layout, source.result(id), body.signature.result.type, null)) {
        return 0;
    }
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        const ref = body.expressionRef(i);
        const row = body.expression(ref);
        if (row.reachable && !generics.written(program, layout, source.expression(id, ref), row.type, null)) {
            return 0;
        }
    }
    let key = paths.step(0, count);
    for (let i: uint32 = 0; i < count; i += 1) {
        const actual = rowAt(body.definition.actuals, i);
        key = paths.argument(program, layout, key, actual);
        if (key === 0) {
            return 0;
        }
    }
    for (let i: uint32 = 0; generic !== null && i < program.types.argumentCount(generic); i += 1) {
        if (!exposures.at(id, i)) {
            continue;
        }
        const actual = program.types.argument(generic, i);
        key = paths.argument(program, layout, key, actual);
        if (key === 0) {
            return 0;
        }
        key = paths.step(key, copying(program, layout, actual) ? 1 : 2);
    }
    if (generic === null || count !== 0 || !exposures.none(program, id, generic)) {
        key = paths.step(key, body.signature.fails ? 1 : 2);
    }
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const row = rowAt(body.bindings, i);
        const declared = row.declared;
        if (!generics.written(program, layout, declared, row.type, null)) {
            return 0;
        }
        if (declared === null || !program.types.at(declared).open || row.mode.owned()) {
            continue;
        }
        const form = loanForm(program, row.type, row.mode.mutable());
        if (form.same(loanMaybe)) {
            const arm = onlyArm(program, row.type);
            if (
                arm === null ||
                onlyArm(program, declared) === null ||
                !loanForm(program, arm, false).same(loanPointer)
            ) {
                return 0;
            }
            key = paths.step(key, 4);
            continue;
        }
        if (!form.same(loanPointer) && !form.same(loanValue)) {
            return 0;
        }
        key = paths.step(key, form.same(loanValue) ? 1 : layout.loans.keeps(row.type) ? 2 : 3);
    }
    return key;
}

function withBit(bits: uint32, set: boolean): uint32 {
    return set ? bits * 2 + 1 : bits * 2;
}

// What Mojo may do with a value of this type: 0 only move it, 1 also end it, 3 also copy it without a word.
function powers(program: Program, layout: Layout, type: TypeId): uint32 {
    return layout.releasing.requiresPlan(type) ? 0 : plainType(program, type) ? 3 : 1;
}

// One bit for each argument of a routine that has a copy, and for each argument of its class that has no planned end. The
// first member of a group has the fewest bits: its bounds hold for all, and its body has every end that one of them has.
function routineBits(program: Program, layout: Layout, routines: Uint32Vector): Uint32Vector {
    let bodies = zeros(routines.count());
    for (let i: uint32 = 0; i < bodies.count(); i += 1) {
        if (routines.at(i) !== 0 && routines.at(i) <= bodies.count()) {
            continue;
        }
        const application = program.instance(new Id<InstanceKey>(i)).application;
        const owner = genericOwner(program, i);
        let bits: uint32 = 0;
        for (let j = application.actuals.count; j > 0; j -= 1) {
            bits = withBit(bits, copying(program, layout, program.at(application.actuals, j - 1)));
        }
        for (let j: uint32 = 0; owner !== null && j < program.types.argumentCount(owner); j += 1) {
            const argument = program.types.argument(owner, j);
            bits = withBit(bits, !layout.releasing.requiresPlan(argument));
        }
        bodies.replace(i, bits);
    }
    return move(bodies);
}

// The member with the fewest bits comes first.
function ranks(bits: Uint32Vector): Uint32Vector {
    let result = zeros(bits.count());
    for (let i: uint32 = 0; i < bits.count(); i += 1) {
        let count: uint32 = 0;
        for (let rest = bits.at(i); rest !== 0; rest = rest / 2) {
            count += rest % 2;
        }
        result.replace(i, count);
    }
    return move(result);
}

// A family whose first member does not serve every other one is split by its bits.
function separateCopies(paths: mut<Paths>, bits: Uint32Vector, firsts: Uint32Vector, keys: mut<Uint32Vector>): boolean {
    const count = keys.count();
    let split = new PairIndex();
    for (let i: uint32 = 0; i < count; i += 1) {
        const first = firsts.at(i);
        const held = bits.at(first);
        if ((held & bits.at(i)) !== held) {
            split.insert(first, 0, 1);
        }
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const key = keys.at(i);
        if (key > count && split.lookup(firsts.at(i), 0) !== null) {
            keys.replace(i, count + paths.step(key - count, bits.at(i) + 1));
        }
    }
    return split.count() !== 0;
}

function firstRoutines(groups: Representatives, count: uint32): Uint32Vector {
    let result = zeros(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        result.replace(i, groups.routine(new Id<InstanceKey>(i)).position);
    }
    return move(result);
}

// A partially shared family can still call a specialization fixed in one position.
function varyingLayouts(program: Program, groups: Representatives, source: Definitions, payloads: Payloads): PairIndex {
    let result = new PairIndex();
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const id = new Id<TypeRow>(i);
        const first = groups.layout(id);
        if (first.same(id)) {
            continue;
        }
        if (onlyArm(program, id) !== null) {
            continue;
        }
        if (genericClass(program, id)) {
            continue;
        }
        if (shaped(program, id)) {
            const count = payloads.count(source, first);
            for (let j: uint32 = 0; j < count; j += 1) {
                const left = payloads.argument(source, first, first, j);
                const right = payloads.argument(source, first, id, j);
                if (!left.same(right)) {
                    result.insert(first.position, j, 1);
                }
            }
            continue;
        }
        for (let j: uint32 = 0; j < program.types.argumentCount(id); j += 1) {
            if (!program.types.argument(first, j).same(program.types.argument(id, j))) {
                result.insert(first.position, j, 1);
            }
        }
    }
    return move(result);
}

function varyingRoutines(program: Program, groups: Representatives): PairIndex {
    let result = new PairIndex();
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        const first = groups.routine(id);
        if (first.same(id)) {
            continue;
        }
        const current = program.instance(id).application;
        const other = program.instance(first).application;
        const owner = current.owner;
        const base = other.owner;
        if (owner !== null && base !== null) {
            for (let j: uint32 = 0; j < program.types.argumentCount(owner); j += 1) {
                if (!program.types.argument(base, j).same(program.types.argument(owner, j))) {
                    result.insert(first.position, j, 1);
                }
            }
        }
        const offset: uint32 = owner === null ? 0 : program.types.argumentCount(owner);
        for (let j: uint32 = 0; j < current.actuals.count; j += 1) {
            if (!program.at(current.actuals, j).same(program.at(other.actuals, j))) {
                result.insert(first.position, offset + j, 1);
            }
        }
    }
    return move(result);
}
function rank(positions: PairIndex, first: uint32, position: uint32): uint32 | null {
    if (positions.lookup(first, position) === null) {
        return null;
    }
    let index: uint32 = 0;
    for (let i: uint32 = 0; i < position; i += 1) {
        if (positions.lookup(first, i) !== null) {
            index += 1;
        }
    }
    return index;
}

export class Families {
    readonly contracts: Contracts;
    private readonly payloads: origins<Payloads, program>;
    private readonly layoutsOpen: PairIndex;
    private readonly routinesOpen: PairIndex;
    readonly source: origins<Definitions, program | layout>;
    readonly groups: Representatives;
    private readonly shapes: Uint32Vector;
    private readonly calls: Uint32Vector;
    // The next application of the same routine, plus one. The representative comes first.
    private readonly following: Uint32Vector;
    readonly generics: Generics;
    // By instance: one if its body stands in the one struct of its class.
    private readonly members: Uint32Vector;
    // By representative type: one if an application of it has a planned end.
    private readonly planned: Uint32Vector;
    private readonly exposures: Exposures;
    // By declaration: where its rows in `floors` start. One row for each argument, then one for each extra parameter: the
    // powers that the arguments of all applications have.
    private readonly starts: Uint32Vector;
    private readonly floors: Uint32Vector;

    constructor(
        program: Program,
        layout: Layout,
        defined: Uint32Vector,
        visible: Uint32Vector,
        witnesses: Uint32Vector,
        given: PairIndex,
    ) {
        const source = new Definitions(program, layout.selected);
        const types = program.types.count();
        const bodies = program.instances();
        const shapes = layoutCounts(source.groups, types);
        const calls = routineCounts(source.groups, bodies);
        const payloads = new Payloads(program, source, shapes);
        const generics = new Generics(program, layout, source);
        const exposures = new Exposures(program, layout, generics, source, given);
        let layouts = zeros(types);
        let routines = zeros(bodies);
        let paths = new Paths();
        for (let i: uint32 = 0; i < types; i += 1) {
            const type = new Id<TypeRow>(i);
            if (shapes.at(source.groups.layout(type).position) < 2 || genericClass(program, type)) {
                continue;
            }
            let key: uint32 = 0;
            if (defined.at(i) !== 0 && visible.at(i) === 0) {
                key = tagged(program, type)
                    ? payloads.key(layout, generics, paths, type, source)
                    : layoutKey(program, layout, generics, paths, type, source);
            }
            layouts.replace(i, key === 0 ? i + 1 : types + key);
        }
        for (let i: uint32 = 0; i < bodies; i += 1) {
            const id = new Id<InstanceKey>(i);
            if (calls.at(source.groups.routine(id).position) < 2) {
                continue;
            }
            let key: uint32 = 0;
            if (!layout.demand.entry(id) && available(program, layout, source, id, witnesses)) {
                key = routineKey(program, layout, generics, exposures, paths, id, source);
            }
            routines.replace(i, key === 0 ? i + 1 : bodies + key);
        }
        const bits = routineBits(program, layout, routines);
        const first = zeros(types);
        const ranking = ranks(bits);
        let groups = source.refine(layouts, routines, first, ranking);
        let positions = varyingRoutines(program, groups);
        let contracts = new Contracts(program, layout, source, groups, positions);
        while (
            contracts.refine(groups, routines) ||
            separateCopies(paths, bits, firstRoutines(groups, bodies), routines)
        ) {
            groups = source.refine(layouts, routines, first, ranking);
            positions = varyingRoutines(program, groups);
            contracts = new Contracts(program, layout, source, groups, positions);
        }
        this.shapes = layoutCounts(groups, types);
        const sizes = routineCounts(groups, bodies);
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
                    floors.append(3);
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
        let inside = zeros(bodies);
        for (let i: uint32 = 0; i < bodies; i += 1) {
            const id = new Id<InstanceKey>(i);
            const owner = genericOwner(program, i);
            const whole = sizes.at(groups.routine(id).position) === calls.at(source.groups.routine(id).position);
            if (
                owner === null ||
                !whole ||
                !layout.demand.body(i) ||
                program.instance(id).application.actuals.count !== 0 ||
                !exposures.none(program, id, owner)
            ) {
                continue;
            }
            // The body has every planned end that an application of the struct has.
            const first = program.instance(groups.routine(id)).application.owner;
            const start = starts.at(program.types.nominalOwner(owner).position);
            let same = first !== null && start !== 0;
            for (let j: uint32 = 0; first !== null && same && j < program.types.argumentCount(first); j += 1) {
                const argument = program.types.argument(first, j);
                same =
                    program.types.kind(argument).same(kindStaticValue) ||
                    (powers(program, layout, argument) === 0) === (floors.at(start - 1 + j) === 0);
            }
            inside.replace(i, same ? 1 : 0);
        }
        let planned = zeros(types);
        for (let i: uint32 = 0; i < types; i += 1) {
            const type = new Id<TypeRow>(i);
            if (defined.at(i) !== 0 && layout.releasing.requiresPlan(type)) {
                planned.replace(groups.layout(type).position, 1);
            }
        }
        this.planned = move(planned);
        this.starts = move(starts);
        this.floors = move(floors);
        this.exposures = move(exposures);
        this.members = move(inside);
        this.generics = move(generics);
        this.calls = move(sizes);
        this.layoutsOpen = varyingLayouts(program, groups, source, payloads);
        this.payloads = move(payloads);
        this.routinesOpen = move(positions);
        this.contracts = move(contracts);
        this.following = members(groups, bodies);
        this.groups = move(groups);
        this.source = move(source);
    }

    first(body: uint32): uint32 {
        return body < this.following.count() ? this.groups.routine(new Id<InstanceKey>(body)).position : body;
    }

    next(body: uint32): uint32 | null {
        if (body >= this.following.count()) {
            return null;
        }
        const position = this.following.at(body);
        return position === 0 ? null : position - 1;
    }

    shapeCount(type: TypeId): uint32 {
        return this.payloads.count(this.source, type);
    }

    shapeName(program: Program, type: TypeId, position: uint32): string | null {
        const family = shapeOf(this.source, type);
        if (family === null) {
            throw new Error("A shared union or record has no source");
        }
        if (!this.payloads.byArm(this.source, type)) {
            return rowAt(family.parameters, position).name;
        }
        const arm = program.types.member(family.pattern, position);
        const shape = program.types.at(arm).shape;
        return is<ClassType>(shape) ? program.name(shape.declaration) : null;
    }

    shapeArgument(type: TypeId, image: TypeId, position: uint32): TypeId {
        return this.payloads.argument(this.source, type, image, position);
    }

    shapeVariable(owner: TypeId, source: TypeId): uint32 | null {
        const family = shapeOf(this.source, owner);
        if (family === null) {
            return null;
        }
        const count = this.shapeCount(owner);
        const arms = this.payloads.byArm(this.source, owner);
        for (let i: uint32 = 0; i < count; i += 1) {
            const formal = arms
                ? this.payloads.program.types.member(family.pattern, i)
                : rowAt(family.parameters, i).type;
            if (formal.same(source)) {
                return this.variable(owner, null, i);
            }
        }
        return null;
    }

    variable(owner: TypeId | null, routine: InstanceId | null, position: uint32): uint32 | null {
        if (routine !== null) {
            const first = this.groups.routine(routine);
            if (this.contracts.association(first, position) !== null) {
                return null;
            }
            const raw = rank(this.routinesOpen, first.position, position);
            if (raw === null) {
                return null;
            }
            let index = raw;
            for (let i: uint32 = 0; i < position; i += 1) {
                if (this.contracts.association(first, i) !== null) {
                    index -= 1;
                }
            }
            return index;
        }
        if (owner === null) {
            return null;
        }
        const program: borrow<Program> = this.payloads.program;
        return genericClass(program, owner)
            ? this.generics.index(program, owner, position)
            : rank(this.layoutsOpen, this.groups.layout(owner).position, position);
    }
    arm(union: TypeId, member: TypeId): TypeId {
        const first = this.groups.layout(union);
        if (first.same(union)) {
            return member;
        }
        const family = this.source.union(union);
        const key = family === null ? null : this.source.arm(family.pattern, member);
        const arm = key === null ? null : this.source.arm(first, key);
        if (arm === null) {
            throw new Error("A shared union requires a unique representative arm");
        }
        return arm;
    }

    tag(program: Program, union: TypeId, member: TypeId): uint32 {
        return absence(program, member) ? 0 : this.arm(union, member).position + 1;
    }

    // The parameters of the struct that its objects own. They decide whether it has a copy, and whether Mojo can end it.
    held(program: Program, type: TypeId): Uint32Vector {
        let result = new Uint32Vector(program.types.count());
        if (!this.applied(type)) {
            return move(result);
        }
        if (!genericClass(program, type)) {
            const count: uint32 = shaped(program, type) ? this.shapeCount(type) : 0;
            for (let i: uint32 = 0; i < count; i += 1) {
                const position = this.variable(type, null, i);
                if (position !== null) {
                    result.append(position);
                }
            }
            return move(result);
        }
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            const position = this.variable(type, null, i);
            if (position !== null && this.generics.holds(program, type, i)) {
                result.append(position);
            }
        }
        const first = this.generics.count(program, type);
        for (let i: uint32 = 0; i < this.generics.extraCount(program, type); i += 1) {
            result.append(first + i);
        }
        return move(result);
    }

    copyable(program: Program, layout: Layout, type: TypeId): boolean {
        if (genericClass(program, type)) {
            return this.generics.copyable(program, type);
        }
        if (layout.copyable(program, type)) {
            return true;
        }
        const first = this.groups.layout(type);
        for (let i: uint32 = 0; this.applied(type) && i < program.types.count(); i += 1) {
            const id = new Id<TypeRow>(i);
            if (this.groups.layout(id).same(first) && layout.copyable(program, id)) {
                return true;
            }
        }
        return false;
    }

    // Whether an application of the struct has an end that the program plans.
    ends(type: TypeId): boolean {
        return this.planned.at(this.groups.layout(type).position) !== 0;
    }

    // Whether the body stands in the one struct of its class, with the parameters of that struct.
    member(id: InstanceId): boolean {
        return this.members.at(id.position) !== 0;
    }

    // What Mojo may do with a value of this parameter of the struct: 0 only move it, 1 also end it, 3 also copy it.
    floor(program: Program, layout: Layout, type: TypeId, position: uint32): uint32 {
        if (genericClass(program, type)) {
            const start = this.starts.at(program.types.nominalOwner(type).position);
            return start === 0 ? 0 : this.floors.at(start - 1 + position);
        }
        const first = this.groups.layout(type);
        let held: uint32 = 3;
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const id = new Id<TypeRow>(i);
            if (this.groups.layout(id).same(first)) {
                held = held & powers(program, layout, this.shapeArgument(first, id, position));
            }
        }
        return held;
    }

    extraFloor(program: Program, layout: Layout, type: TypeId, number: uint32): uint32 {
        return this.floor(program, layout, type, program.types.argumentCount(type) + number);
    }

    // The same for a parameter of its class in the body of a routine, for all applications that the body stands for.
    power(program: Program, layout: Layout, id: InstanceId, position: uint32): uint32 {
        const owner = program.instance(id).application.owner;
        if (owner === null) {
            return 0;
        }
        if (this.member(id)) {
            return this.floor(program, layout, owner, position);
        }
        let held: uint32 = 3;
        for (let at: uint32 | null = this.first(id.position); at !== null; at = this.next(at)) {
            const type = program.instance(new Id<InstanceKey>(at)).application.owner;
            if (type !== null) {
                held = held & powers(program, layout, program.types.argument(type, position));
            }
        }
        return held;
    }

    // Whether a value of this declared type only moves in the body of a routine, though its type here is a number.
    passes(program: Program, layout: Layout, id: InstanceId, declared: TypeId): boolean {
        if (!program.types.at(declared).open) {
            return false;
        }
        const owner = genericOwner(program, id.position);
        const shape = program.types.at(declared).shape;
        if (owner === null) {
            return false;
        }
        if (is<Variable>(shape)) {
            return (
                program.types.nominalOwner(owner).same(shape.declaration) &&
                this.power(program, layout, id, shape.position) < 3
            );
        }
        if (program.types.kind(declared).same(kindUnion)) {
            for (let i: uint32 = 0; i < program.types.memberCount(declared); i += 1) {
                if (this.passes(program, layout, id, program.types.member(declared, i))) {
                    return true;
                }
            }
            return false;
        }
        for (let i: uint32 = 0; i < program.types.argumentCount(declared); i += 1) {
            if (this.passes(program, layout, id, program.types.argument(declared, i))) {
                return true;
            }
        }
        return false;
    }

    // Whether the body depends on the native form of this argument of its class.
    exposed(program: Program, id: InstanceId, position: uint32): boolean {
        return genericOwner(program, id.position) === null || this.exposures.at(this.groups.routine(id), position);
    }

    constraint(program: Program, layout: Layout, type: TypeId): Intrinsic {
        return plainType(program, type)
            ? intrinsicImplicitlyCopyable
            : layout.copyable(program, type)
              ? intrinsicCopyable
              : intrinsicMovable;
    }

    routine(id: InstanceId): boolean {
        return this.calls.at(this.groups.routine(id).position) > 1;
    }
    applied(type: TypeId): boolean {
        const program: borrow<Program> = this.payloads.program;
        if (genericClass(program, type)) {
            return this.generics.count(program, type) + this.generics.extraCount(program, type) !== 0;
        }
        return this.shapes.at(this.groups.layout(type).position) > 1;
    }
}
