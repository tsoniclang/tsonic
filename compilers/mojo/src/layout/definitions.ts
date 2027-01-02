import { StepInputs } from "./step-input.js";
import { Changes } from "./changes.js";
import { IdList } from "@base/identity/list";
import { Contracts, Answers } from "./contracts.js";

import { intrinsicCopyable, intrinsicImplicitlyCopyable, intrinsicMovable } from "../tree/intrinsic.js";
import type { Intrinsic } from "../tree/intrinsic.js";
import { absence, onlyArm, shaped, tagged } from "./union.js";
import { plainType } from "./shape.js";
import { kindRecord, kindStaticValue, kindString, kindTypeConstructor, kindUnion } from "@types/domains/domains";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { ConstructorBody, Host, instanceTarget } from "@program/targets/control/bodies";
import { Definitions, type Representatives } from "@program/targets/definitions";
import type { SharedShape } from "@program/targets/families";
import { ClassType, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { fieldRun, genericClass, openField } from "./class.js";
import { Bounds, BoundInputs, memberBody, openBody, powers, recordOwns } from "./bounds.js";
import type { Dependence } from "@program/targets/parameters/dependence";
import { dependence, genericOwner } from "./exposure.js";
import { Generics, payloadBinders } from "./generic.js";
import type { Layout } from "./layout.js";
import { loanForm, loanPointer, loanValue, loanMaybe } from "./loan.js";
import { routineSubject, type Subject } from "@program/targets/parameters/subject";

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
    exact: PairIndex;
    private index: PairIndex;

    constructor() {
        this.index = new PairIndex();
        this.exact = new PairIndex();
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

function shapeOf(source: Definitions, type: TypeId): origins<SharedShape | null, source> {
    return source.union(type) ?? source.record(type);
}

class Payloads {
    readonly program: borrow<Program, program>;
    private readonly arms: Uint32Vector;

    constructor(program: Program, source: Definitions) {
        this.program = program;
        this.arms = payloadBinders(program, source);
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
                ? source.arm(image, family.pattern, this.program.types.member(family.pattern, position))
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
            const arm = source.arm(type, family.pattern, member);
            if (arm === null || layout.boxes.has(arm)) {
                return 0;
            }
            if (absence(program, arm)) {
                continue;
            }
            if (!this.byArm(source, type) && !generics.written(program, layout, member, arm)) {
                return 0;
            }
            key = paths.step(key, program.implicit(arm) ? 1 : 2);
            key = paths.step(key, loanForm(program, arm, false).whole ? 1 : 2);
        }
        // A parameter nested in One[T] does not determine how the union lends One[T].
        // Only an entire arm supplied as an argument needs its own passing convention.
        if (!this.byArm(source, type)) {
            return key;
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

// Keys use the same selected forms and source identities for every record and routine.
class Forms {
    readonly inputs: borrow<StepInputs, inputs>;
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;
    readonly source: borrow<Definitions, source>;

    constructor(program: Program, layout: Layout, source: Definitions, inputs: StepInputs) {
        this.inputs = inputs;
        this.program = program;
        this.layout = layout;
        this.source = source;
    }
}

function layoutKey(forms: Forms, generics: Generics, paths: mut<Paths>, type: TypeId): uint32 {
    const program: borrow<Program> = forms.program;
    const layout: borrow<Layout> = forms.layout;
    const source: borrow<Definitions> = forms.source;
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
        if (!generics.written(program, layout, declared, field.type)) {
            return 0;
        }
    }
    let key = paths.step(0, layout.reads(type) ? 1 : 2);
    key = paths.step(key, layout.changes(type) ? 1 : 2);
    for (let i: uint32 = 0; i < rowCount(family.parameters); i += 1) {
        const actual = family.argument(type, i);
        if (actual === null || program.types.at(actual).open || program.types.kind(actual).same(kindStaticValue)) {
            return 0;
        }
    }
    return key;
}

function routineKey(
    forms: Forms,
    generics: Generics,
    exposures: Dependence,
    paths: mut<Paths>,
    id: InstanceId,
): uint32 {
    const program: borrow<Program> = forms.program;
    const layout: borrow<Layout> = forms.layout;
    const source: borrow<Definitions> = forms.source;
    const body = layout.selected.body(id.position, new Host());
    const owner = body.definition.owner;
    const count = rowCount(body.definition.actuals);
    if (owner === null && count === 0) {
        return 0;
    }
    if (owner !== null && count !== 0 && is<ConstructorBody>(body.form)) {
        return 0;
    }
    if (exposures.refused(id)) {
        return 0;
    }
    if (!generics.written(program, layout, source.result(id), body.signature.result.type)) {
        return 0;
    }
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        const ref = body.expressionRef(i);
        const row = body.expression(ref);
        if (row.reachable && !generics.written(program, layout, source.expression(id, ref), row.type)) {
            return 0;
        }
    }
    const subject = routineSubject(program, layout.selected, id);
    const header = paths.step(0, count);
    let key = paths.step(header, layout.looped(body.number) ? 1 : 2);
    for (let i: uint32 = 0; i < subject.count; i += 1) {
        if (!exposures.at(id, i)) {
            continue;
        }
        const actual = subject.actual(program, i);
        const exact = paths.exact.lookup(id.position, i) !== null;
        key = paths.step(key, exact ? actual.position + 1 : 0);
        key = paths.argument(program, layout, key, actual);
        if (key === 0) {
            return 0;
        }
        key = paths.step(key, copying(program, layout, actual) ? 1 : 2);
    }
    const input = forms.inputs.at(id);
    key = paths.step(key, input === null ? 0 : input.declared.position + 1);
    if (input !== null) {
        key = paths.step(key, layout.releaseLooped(input.type) ? 1 : 2);
        const raises = layout.releasing.throws(input.type);
        key = paths.step(key, body.signature.fails === raises ? 1 : raises ? 2 : 3);
    } else if (!exposures.none(program, id)) {
        key = paths.step(key, body.signature.fails ? 1 : 2);
    }
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const row = rowAt(body.bindings, i);
        const declared = row.declared;
        if (!generics.written(program, layout, declared, row.type)) {
            return 0;
        }
        if (declared === null || !program.types.at(declared).open || row.mode.owned()) {
            continue;
        }
        const inside = onlyArm(program, declared) ?? declared;
        const position = row.mode.read() ? subject.position(program, inside) : null;
        if (position !== null && !exposures.at(id, position)) {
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

// The member with the fewest bits comes first. With equal ends prefer the one with failure exits.
function ranks(layout: Layout, bits: Uint32Vector): Uint32Vector {
    let result = zeros(bits.count());
    for (let i: uint32 = 0; i < bits.count(); i += 1) {
        let count: uint32 = 0;
        for (let rest = bits.at(i); rest !== 0; rest = rest / 2) {
            count += rest % 2;
        }
        const fails = layout.demand.body(i) && layout.selected.body(i, new Host()).signature.fails;
        const order = count * 2;
        result.replace(i, fails ? order : order + 1);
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

// One body of a group that fails makes all of them fail. An application that cannot fail keeps a body of its own only where
// a caller has no exit for the failure.
function separateFailures(
    layout: Layout,
    inputs: StepInputs,
    groups: Representatives,
    paths: mut<Paths>,
    keys: mut<Uint32Vector>,
): boolean {
    const count = keys.count();
    let split = new PairIndex();
    for (let i: uint32 = 0; i < layout.bodies.count; i += 1) {
        if (!layout.demand.body(i)) {
            continue;
        }
        const body = layout.selected.body(i, new Host());
        const first = i < count ? groups.routine(new Id<InstanceKey>(i)) : null;
        const fails =
            first === null ? body.signature.fails : layout.selected.body(first.position, new Host()).signature.fails;
        if (first !== null && body.signature.fails && !fails) {
            split.insert(first.position, 0, 1);
        }
        for (let j: uint32 = 0; j < body.expressionCount() && !fails; j += 1) {
            const row = body.expression(body.expressionRef(j));
            const target = row.reachable ? instanceTarget(row.kind) : null;
            if (
                target === null ||
                inputs.at(target) !== null ||
                layout.selected.body(target.position, new Host()).signature.fails
            ) {
                continue;
            }
            const callee = groups.routine(target);
            if (layout.selected.body(callee.position, new Host()).signature.fails) {
                split.insert(callee.position, 0, 1);
            }
        }
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const key = keys.at(i);
        if (key > count && split.lookup(groups.routine(new Id<InstanceKey>(i)).position, 0) !== null) {
            const fails = layout.selected.body(i, new Host()).signature.fails;
            keys.replace(i, count + paths.step(key - count, fails ? 1 : 2));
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

// Only a group using both signatures needs the error parameter on the step.
function varyingErrors(layout: Layout, groups: Representatives, inputs: StepInputs, count: uint32): Uint32Vector {
    let result = zeros(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        const id = new Id<InstanceKey>(i);
        if (inputs.at(id) === null) {
            continue;
        }
        const first = groups.routine(id);
        if (
            !first.same(id) &&
            layout.selected.body(i, new Host()).signature.fails !==
                layout.selected.body(first.position, new Host()).signature.fails
        ) {
            result.replace(first.position, 1);
        }
    }
    return move(result);
}

// A partially shared family can still call a specialization fixed in one position.
function openLayouts(
    program: Program,
    groups: Representatives,
    layouts: Uint32Vector,
    source: Definitions,
    payloads: Payloads,
): PairIndex {
    let result = new PairIndex();
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const id = new Id<TypeRow>(i);
        const first = groups.layout(id);
        if (shaped(program, id) && !payloads.byArm(source, id)) {
            // An enclosing declaration can supply its own variables even to the only application.
            if (first.same(id) && layouts.at(i) > program.types.count()) {
                const count = payloads.count(source, id);
                for (let j: uint32 = 0; j < count; j += 1) {
                    result.insert(i, j, 1);
                }
            }
            continue;
        }
        if (first.same(id) || onlyArm(program, id) !== null || genericClass(program, id)) {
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

// By representative and position: the written body has a parameter there. A function keeps the parameters of its
// declaration, also with a single application, because a generic caller hands on its own.
function openRoutines(
    program: Program,
    layout: Layout,
    exposures: Dependence,
    groups: Representatives,
    routines: Uint32Vector,
): PairIndex {
    let result = new PairIndex();
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        if (routines.at(i) <= program.instances() || !groups.routine(id).same(id)) {
            continue;
        }
        const subject = routineSubject(program, layout.selected, id);
        for (let j: uint32 = 0; j < subject.count; j += 1) {
            const kind = program.types.kind(subject.actual(program, j));
            const plain = !kind.same(kindTypeConstructor) && !kind.same(kindStaticValue);
            if (plain && subject.alias(program, j) === null && !exposures.at(id, j)) {
                result.insert(i, j, 1);
            }
        }
    }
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
        const subject = routineSubject(program, layout.selected, id);
        for (let j: uint32 = 0; j < current.actuals.count; j += 1) {
            if (
                subject.alias(program, offset + j) === null &&
                !program.at(current.actuals, j).same(program.at(other.actuals, j))
            ) {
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

function openBodies(program: Program, layout: Layout, positions: PairIndex): Uint32Vector {
    const bodies = program.instances();
    let opened = zeros(bodies);
    for (let i: uint32 = 0; i < bodies; i += 1) {
        for (let j: uint32 = 0; j < routineSubject(program, layout.selected, new Id<InstanceKey>(i)).count; j += 1) {
            if (positions.lookup(i, j) !== null) {
                opened.replace(i, 1);
            }
        }
    }
    return move(opened);
}

export class FamilySelection {
    readonly defined: borrow<Uint32Vector, defined>;
    readonly visible: borrow<Uint32Vector, visible>;
    readonly witnesses: borrow<Uint32Vector, witnesses>;

    constructor(defined: Uint32Vector, visible: Uint32Vector, witnesses: Uint32Vector) {
        this.defined = defined;
        this.visible = visible;
        this.witnesses = witnesses;
    }
}

function structuralKeys(
    forms: Forms,
    selected: FamilySelection,
    payloads: Payloads,
    generics: mut<Generics>,
    paths: mut<Paths>,
): Uint32Vector {
    const program: borrow<Program> = forms.program;
    const source: borrow<Definitions> = forms.source;
    const layout: borrow<Layout> = forms.layout;
    const types = program.types.count();
    let layouts = zeros(types);
    // A record or union can contain another. Repeat until no nested layout loses its parameters.
    let moved = true;
    while (moved) {
        moved = false;
        let common = zeros(types);
        for (let i: uint32 = 0; i < types; i += 1) {
            const type = new Id<TypeRow>(i);
            const record = program.types.kind(type).same(kindRecord);
            const union = tagged(program, type);
            if (!record && !union) {
                continue;
            }
            let key: uint32 = 0;
            if (selected.defined.at(i) !== 0 && selected.visible.at(i) === 0) {
                key = union
                    ? payloads.key(layout, generics, paths, type, source)
                    : layoutKey(forms, generics, paths, type);
            }
            layouts.replace(i, key === 0 ? i + 1 : types + key);
            if (key === 0 || (union && payloads.byArm(source, type))) {
                moved = generics.close(type) || moved;
            } else {
                const first = source.groups.layout(type).position;
                const prior = common.at(first);
                common.replace(first, prior === 0 || prior === key ? key : 0xffff_ffff);
            }
        }
        for (let i: uint32 = 0; i < types; i += 1) {
            const type = new Id<TypeRow>(i);
            if (common.at(source.groups.layout(type).position) === 0xffff_ffff) {
                moved = generics.close(type) || moved;
            }
        }
    }
    return move(layouts);
}

export class Families {
    readonly stepInputs: StepInputs;
    readonly contracts: Contracts;
    private readonly payloads: origins<Payloads, program>;
    private readonly layoutsOpen: PairIndex;
    private readonly routinesOpen: PairIndex;
    readonly source: borrow<Definitions, layout>;
    readonly groups: Representatives;
    private readonly opened: Uint32Vector;
    // The next application of the same routine, plus one. The representative comes first.
    private readonly following: Uint32Vector;
    readonly changes: origins<Changes, program | layout>;
    readonly generics: Generics;
    // By instance: one if its body stands in the one struct of its class.
    private readonly members: Uint32Vector;
    // By representative type: one if an application of it has a planned end.
    private readonly planned: Uint32Vector;
    private readonly exposures: Dependence;
    private readonly varyingErrors: Uint32Vector;
    private readonly bounds: Bounds;

    constructor(program: Program, layout: Layout, selected: FamilySelection) {
        const source: borrow<Definitions> = layout.source;
        const types = program.types.count();
        const bodies = program.instances();
        const calls = routineCounts(source.groups, bodies);
        const payloads = new Payloads(program, source);
        let generics = new Generics(program, layout);
        let routines = zeros(bodies);
        let paths = new Paths();
        const answers = new Answers(program, layout, selected.witnesses);
        const inputs = new StepInputs(program, layout);
        const forms = new Forms(program, layout, source, inputs);
        const layouts = structuralKeys(forms, selected, payloads, generics, paths);
        const exposures = dependence(program, layout, generics, inputs, paths.exact);
        for (let i: uint32 = 0; i < bodies; i += 1) {
            const id = new Id<InstanceKey>(i);
            let key: uint32 = 0;
            if (layout.demand.body(i) && !layout.demand.entry(id) && answers.available(program, layout, id)) {
                key = routineKey(forms, generics, exposures, paths, id);
            }
            routines.replace(i, key === 0 ? i + 1 : bodies + key);
        }
        const bits = routineBits(program, layout, routines);
        // A record is written from an application with a planned end, because its struct then has one.
        let first = zeros(types);
        for (let i: uint32 = 0; i < types; i += 1) {
            first.replace(i, selected.defined.at(i) !== 0 && layout.releasing.requiresPlan(new Id<TypeRow>(i)) ? 0 : 1);
        }
        const ranking = ranks(layout, bits);
        let groups = source.refine(layouts, routines, first, ranking);
        let positions = openRoutines(program, layout, exposures, groups, routines);
        let contracts = new Contracts(program, layout, answers, groups, positions);
        while (
            contracts.refine(groups, routines) ||
            separateCopies(paths, bits, firstRoutines(groups, bodies), routines) ||
            separateFailures(layout, inputs, groups, paths, routines)
        ) {
            groups = source.refine(layouts, routines, first, ranking);
            positions = openRoutines(program, layout, exposures, groups, routines);
            contracts = new Contracts(program, layout, answers, groups, positions);
        }
        const sizes = routineCounts(groups, bodies);
        const open = openLayouts(program, groups, layouts, source, payloads);
        let bounds = new Bounds(program, layout, selected.defined, generics, source);
        let inside = zeros(bodies);
        for (let i: uint32 = 0; i < bodies; i += 1) {
            const id = new Id<InstanceKey>(i);
            const owner = genericOwner(program, i);
            const whole = sizes.at(groups.routine(id).position) === calls.at(source.groups.routine(id).position);
            if (
                owner === null ||
                !layout.demand.body(i) ||
                // Which selects each constructor overload, including the executor signature.
                (!whole &&
                    (routines.at(i) <= bodies || !is<ConstructorBody>(layout.selected.body(i, new Host()).form))) ||
                inputs.at(id) !== null ||
                !routineSubject(program, layout.selected, id).plain(program) ||
                !exposures.none(program, id)
            ) {
                continue;
            }
            inside.replace(i, bounds.has(program, source, owner) ? 1 : 0);
        }
        let planned = zeros(types);
        for (let i: uint32 = 0; i < types; i += 1) {
            const type = new Id<TypeRow>(i);
            if (selected.defined.at(i) !== 0 && layout.releasing.requiresPlan(type)) {
                planned.replace(groups.layout(type).position, 1);
            }
        }
        this.planned = move(planned);
        const opened = openBodies(program, layout, positions);
        bounds.settle(program, layout, new BoundInputs(source, generics, groups, inside, opened));
        this.bounds = move(bounds);
        this.varyingErrors = varyingErrors(layout, groups, inputs, bodies);
        this.stepInputs = move(inputs);
        this.exposures = move(exposures);
        this.members = move(inside);
        this.changes = new Changes(program, layout, source);
        this.generics = move(generics);
        this.opened = move(opened);
        this.layoutsOpen = move(open);
        this.payloads = move(payloads);
        this.routinesOpen = move(positions);
        this.contracts = move(contracts);
        this.following = members(groups, bodies);
        this.groups = move(groups);
        this.source = layout.source;
    }

    // Whether the body needs arguments that Mojo can end by itself. A method then has a condition, a function a bound.
    ended(id: InstanceId, position: uint32): boolean {
        return this.bounds.ended(this.groups.routine(id), position);
    }

    // The parameter of the class that an own parameter of the method names.
    alias(program: Program, layout: Layout, id: InstanceId, position: uint32): uint32 | null {
        return routineSubject(program, layout.selected, id).alias(program, position);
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
        const arm = this.image(this.groups.layout(union), union, member);
        if (arm === null) {
            throw new Error("A shared union requires a unique representative arm");
        }
        return arm;
    }

    // The same alternative in another application of one declared union.
    image(to: TypeId, from: TypeId, member: TypeId): TypeId | null {
        if (to.same(from)) {
            return member;
        }
        const family = this.source.union(from);
        const key = family === null ? null : this.source.arm(family.pattern, from, member);
        return family === null || key === null ? null : this.source.arm(to, family.pattern, key);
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
                const record = program.types.kind(type).same(kindRecord);
                if (position !== null && (!record || recordOwns(program, this.generics, this.source, type, i))) {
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
        return memberBody(this.members, id);
    }

    // What Mojo may do with a value of this parameter of the struct: 0 only move it, 1 also end it, 3 also copy it.
    floor(program: Program, layout: Layout, type: TypeId, position: uint32): uint32 {
        if (this.bounds.has(program, this.source, type)) {
            return this.bounds.floor(program, this.source, type, position);
        }
        const first = this.groups.layout(type);
        let held: uint32 = program.implicit(type) || this.payloads.byArm(this.source, type) ? 3 : 1;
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

    // Whether a value of this declared type only moves in the body of a routine, though its type here is a number.
    passes(program: Program, layout: Layout, id: InstanceId, declared: TypeId): boolean {
        return this.moves(program, routineSubject(program, layout.selected, id), this.groups.routine(id), declared);
    }

    private moves(program: Program, subject: Subject, first: InstanceId, declared: TypeId): boolean {
        if (!program.types.open(declared)) {
            return false;
        }
        const position = subject.position(program, declared);
        if (position !== null) {
            return !this.exposures.at(first, position);
        }
        const union = program.types.kind(declared).same(kindUnion);
        const count = union ? program.types.memberCount(declared) : program.types.argumentCount(declared);
        for (let i: uint32 = 0; i < count; i += 1) {
            const inside = union ? program.types.member(declared, i) : program.types.argument(declared, i);
            if (this.moves(program, subject, first, inside)) {
                return true;
            }
        }
        return false;
    }

    // The first application of the declaration, whatever body it has.
    template(id: InstanceId): InstanceId {
        return this.exposures.first(id);
    }

    // Whether a function can choose between the bodies of this routine by the type, and whether one is needed.
    chosen(id: InstanceId): boolean {
        return this.exposures.chosen(this.template(id));
    }
    asked(id: InstanceId): boolean {
        return this.exposures.asked(this.template(id));
    }

    // The applications between which that function chooses.
    choices(program: Program, layout: Layout, first: InstanceId): IdList<InstanceKey> {
        let result = new IdList<InstanceKey>();
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            const id = new Id<InstanceKey>(i);
            if (layout.demand.body(i) && this.template(id).same(first)) {
                result.append(id);
            }
        }
        return move(result);
    }

    // Whether the body depends on the native form of this argument.
    exposed(id: InstanceId, position: uint32): boolean {
        return this.exposures.at(this.groups.routine(id), position);
    }

    constraint(program: Program, layout: Layout, type: TypeId): Intrinsic {
        return plainType(program, type)
            ? intrinsicImplicitlyCopyable
            : layout.copyable(program, type)
              ? intrinsicCopyable
              : intrinsicMovable;
    }

    // Whether the function is written with parameters.
    stepError(id: InstanceId): boolean {
        return this.varyingErrors.at(this.groups.routine(id).position) !== 0;
    }
    routine(id: InstanceId): boolean {
        return openBody(this.opened, this.groups, id);
    }
    applied(type: TypeId): boolean {
        const program: borrow<Program> = this.payloads.program;
        if (genericClass(program, type)) {
            return this.generics.count(program, type) + this.generics.extraCount(program, type) !== 0;
        }
        const first = this.groups.layout(type);
        if (this.layoutsOpen.lookup(first.position, 0) !== null) {
            return true;
        }
        if (tagged(program, type) && this.payloads.byArm(this.source, type)) {
            for (let i: uint32 = 1; i < program.types.memberCount(type); i += 1) {
                if (this.layoutsOpen.lookup(first.position, i) !== null) {
                    return true;
                }
            }
        }
        return false;
    }
}
