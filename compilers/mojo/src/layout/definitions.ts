import { Contracts, available } from "./contracts.js";

import { Cleanup } from "@core/storage/layout";
import { intrinsicCopyable, intrinsicImplicitlyCopyable, intrinsicMovable } from "../tree/intrinsic.js";
import type { Intrinsic } from "../tree/intrinsic.js";
import { absence, onlyArm, tagged } from "./union.js";
import { plainType } from "./shape.js";
import { kindString, kindStaticValue, kindNominal, kindList } from "@types/domains/domains";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host, ConstructorBody } from "@program/targets/control/bodies";
import { Definitions, type Representatives } from "@program/targets/definitions";
import { ClassType, Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { ownStruct } from "./class.js";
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

// Refine matching positions by both the native bound and the shared release path.
class Paths {
    private index: PairIndex;
    private readonly releases: Uint32Vector;

    constructor(program: Program, layout: Layout, source: Definitions) {
        let planned = zeros(program.types.count());
        for (let i: uint32 = 0; i < planned.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (!program.types.at(type).open && layout.releasing.requiresPlan(type)) {
                planned.replace(i, 1);
            }
        }
        this.releases = source.releasePaths(planned);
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
        const bound = this.step(previous, plainType(program, type) ? 1 : layout.copyable(program, type) ? 2 : 3);
        const path = this.releases.at(type.position);
        return this.step(bound, path);
    }
}

// A fixed position may coincide with an actual. Only retained open positions vary.
function nativePath(
    program: Program,
    layout: Layout,
    declared: TypeId | null,
    type: TypeId,
    source: Definitions | null,
): boolean {
    if (declared === null || !program.types.at(declared).open) {
        return true;
    }
    const kind = program.types.kind(declared);
    const shape = program.types.at(declared).shape;
    if (is<Variable>(shape)) {
        return true;
    }
    const arm = onlyArm(program, declared);
    if (arm !== null) {
        const actual = onlyArm(program, type);
        return actual !== null && !layout.boxes.has(actual) && nativePath(program, layout, arm, actual, source);
    }
    if (source !== null && tagged(program, declared) && tagged(program, type)) {
        const family = source.union(type);
        if (family === null) {
            return false;
        }
        for (let i: uint32 = 0; i < rowCount(family.parameters); i += 1) {
            const formal = family.argument(declared, i);
            const argument = family.argument(type, i);
            if (formal === null || argument === null || !nativePath(program, layout, formal, argument, source)) {
                return false;
            }
        }
        return true;
    }
    if (!kind.same(program.types.kind(type)) || !(kind.same(kindList) || kind.same(kindNominal))) {
        return false;
    }
    if (kind.same(kindNominal)) {
        const actual = program.types.at(type).shape;
        if (!is<ClassType>(shape) || !is<ClassType>(actual) || !shape.declaration.same(actual.declaration)) {
            return false;
        }
    }
    const count = program.types.argumentCount(declared);
    if (count !== program.types.argumentCount(type)) {
        return false;
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        if (
            !nativePath(program, layout, program.types.argument(declared, i), program.types.argument(type, i), source)
        ) {
            return false;
        }
    }
    return true;
}

// An associated error can describe a single direct end. A hook, an executor,
// a container or independent ends need their own release contracts.
function directRelease(program: Program, layout: Layout, type: TypeId): uint32 | null {
    if (!layout.standaloneEnd(program, type)) {
        return null;
    }
    const cleanup = program.cleanup(type);
    if (is<Cleanup>(cleanup) && cleanup.hook !== null) {
        return null;
    }
    const shape = program.classLayout(type);
    if (shape === null) {
        return null;
    }
    let position: uint32 | null = null;
    for (let i: uint32 = 0; i < shape.fields.count; i += 1) {
        const field = program.field(program.at(shape.fields, i));
        if (!field.content.owned() || !layout.releasing.requiresPlan(field.type)) {
            continue;
        }
        const declared = field.declared;
        if (position !== null || declared === null || !layout.standaloneEnd(program, field.type)) {
            return null;
        }
        const part = program.types.at(declared).shape;
        if (!is<Variable>(part) || part.asked) {
            return null;
        }
        position = part.position;
    }
    return position;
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
        const family = source.union(type);
        if (family === null) {
            throw new Error("A common tagged union needs an open definition");
        }
        return this.byArm(source, type) ? this.program.types.memberCount(family.pattern) : rowCount(family.parameters);
    }

    argument(source: Definitions, type: TypeId, image: TypeId, position: uint32): TypeId {
        const family = source.union(type);
        if (family !== null) {
            const actual = this.byArm(source, type)
                ? source.arm(image, this.program.types.member(family.pattern, position))
                : family.argument(image, position);
            if (actual !== null) {
                return actual;
            }
        }
        throw new Error("A common tagged union needs a corresponding argument");
    }

    key(layout: Layout, paths: mut<Paths>, type: TypeId, source: Definitions): uint32 {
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
            if (!this.byArm(source, type) && !nativePath(program, layout, member, arm, source)) {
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
        }
        return key;
    }
}

function layoutKey(program: Program, layout: Layout, paths: mut<Paths>, type: TypeId, source: Definitions): uint32 {
    const arm = onlyArm(program, type);
    if (arm !== null) {
        if (layout.boxes.has(arm) || layout.releasing.requiresPlan(type)) {
            return 0;
        }
        const text = program.types.kind(arm).same(kindString);
        const form = loanForm(program, arm, false);
        const optional = paths.step(0, text ? 1 : form.whole ? 2 : 3);
        return paths.argument(program, layout, optional, arm);
    }
    if (
        !ownStruct(program, type) ||
        program.packed(type) !== null ||
        layout.selected.facts.names.alias(type) !== null
    ) {
        return 0;
    }
    const shape = program.classLayout(type);
    if (shape === null) {
        return 0;
    }
    for (let i: uint32 = 0; i < shape.fields.count; i += 1) {
        const field = program.field(program.at(shape.fields, i));
        if (!nativePath(program, layout, field.declared, field.type, source)) {
            return 0;
        }
    }
    let key = paths.step(0, layout.copyable(program, type) ? 1 : 2);
    key = paths.step(key, layout.reads(type) ? 1 : 2);
    key = paths.step(key, layout.changes(type) ? 1 : 2);
    const direct = directRelease(program, layout, type);
    for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
        const actual = program.types.argument(type, i);
        const fixed = (direct === null || direct !== i) && layout.releasing.requiresPlan(actual);
        key = paths.step(key, fixed ? actual.position + 1 : 0);
        key = paths.argument(program, layout, key, actual);
        if (key === 0) {
            return 0;
        }
    }
    return key;
}

function routineKey(program: Program, layout: Layout, paths: mut<Paths>, id: InstanceId, source: Definitions): uint32 {
    const body = layout.selected.body(id.position, new Host());
    const owner = body.definition.owner;
    const count = rowCount(body.definition.actuals);
    if (owner === null && count === 0) {
        return 0;
    }
    if (owner !== null && count !== 0) {
        const receiver = body.signature.receiver;
        if (is<ConstructorBody>(body.form) || (receiver !== null && body.binding(receiver).storage.partial)) {
            return 0;
        }
    }
    if (!nativePath(program, layout, source.result(id), body.signature.result.type, null)) {
        return 0;
    }
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        const ref = body.expressionRef(i);
        const row = body.expression(ref);
        if (row.reachable && !nativePath(program, layout, source.expression(id, ref), row.type, null)) {
            return 0;
        }
    }
    let key = paths.step(0, count);
    for (let i: uint32 = 0; i < count; i += 1) {
        const actual = rowAt(body.definition.actuals, i);
        key = paths.step(key, layout.releasing.requiresPlan(actual) ? actual.position + 1 : 0);
        key = paths.argument(program, layout, key, actual);
        if (key === 0) {
            return 0;
        }
    }
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const row = rowAt(body.bindings, i);
        const declared = row.declared;
        if (!nativePath(program, layout, declared, row.type, null)) {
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

// Ordinary methods may specialize the first input outside a generic struct.
// Only an initializer or a partial move must be part of the struct itself.
function separateMembers(program: Program, layout: Layout, groups: Representatives, keys: mut<Uint32Vector>): boolean {
    const shapes = layoutCounts(groups, keys.count());
    const calls = routineCounts(groups, program.instances());
    let changed = false;
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        if (!layout.demand.body(i)) {
            continue;
        }
        const owner = program.instance(new Id<InstanceKey>(i)).application.owner;
        if (owner === null) {
            continue;
        }
        const size = shapes.at(groups.layout(owner).position);
        const first = groups.routine(new Id<InstanceKey>(i));
        if (size > 1 && calls.at(first.position) !== size) {
            const body = layout.selected.body(i, new Host());
            const receiver = body.signature.receiver;
            if (is<ConstructorBody>(body.form) || (receiver !== null && body.binding(receiver).storage.partial)) {
                keys.replace(owner.position, owner.position + 1);
                changed = true;
            }
        }
    }
    return changed;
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
        if (tagged(program, id)) {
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

    constructor(
        program: Program,
        layout: Layout,
        defined: Uint32Vector,
        visible: Uint32Vector,
        witnesses: Uint32Vector,
    ) {
        const source = new Definitions(program, layout.selected, true);
        const types = program.types.count();
        const bodies = program.instances();
        const shapes = layoutCounts(source.groups, types);
        const calls = routineCounts(source.groups, bodies);
        const payloads = new Payloads(program, source, shapes);
        let layouts = zeros(types);
        let routines = zeros(bodies);
        let paths = new Paths(program, layout, source);
        for (let i: uint32 = 0; i < types; i += 1) {
            const type = new Id<TypeRow>(i);
            if (shapes.at(source.groups.layout(type).position) < 2) {
                continue;
            }
            let key: uint32 = 0;
            if (defined.at(i) !== 0 && visible.at(i) === 0) {
                key = tagged(program, type)
                    ? payloads.key(layout, paths, type, source)
                    : layoutKey(program, layout, paths, type, source);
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
                key = routineKey(program, layout, paths, id, source);
            }
            routines.replace(i, key === 0 ? i + 1 : bodies + key);
        }
        let groups = source.refine(layouts, routines);
        let positions = varyingRoutines(program, groups);
        let contracts = new Contracts(program, layout, source, groups, positions);
        while (separateMembers(program, layout, groups, layouts) || contracts.refine(groups, routines)) {
            groups = source.refine(layouts, routines);
            positions = varyingRoutines(program, groups);
            contracts = new Contracts(program, layout, source, groups, positions);
        }
        this.shapes = layoutCounts(groups, types);
        this.calls = routineCounts(groups, bodies);
        this.layoutsOpen = varyingLayouts(program, groups, source, payloads);
        this.payloads = move(payloads);
        this.routinesOpen = move(positions);
        this.contracts = move(contracts);
        this.groups = move(groups);
        this.source = move(source);
    }
    unionCount(type: TypeId): uint32 {
        return this.payloads.count(this.source, type);
    }

    unionName(program: Program, type: TypeId, position: uint32): string | null {
        const family = this.source.union(type);
        if (family === null) {
            throw new Error("A shared union has no source");
        }
        if (!this.payloads.byArm(this.source, type)) {
            return rowAt(family.parameters, position).name;
        }
        const arm = program.types.member(family.pattern, position);
        const shape = program.types.at(arm).shape;
        return is<ClassType>(shape) ? program.name(shape.declaration) : null;
    }

    unionArgument(type: TypeId, image: TypeId, position: uint32): TypeId {
        return this.payloads.argument(this.source, type, image, position);
    }

    unionVariable(owner: TypeId, source: TypeId): uint32 | null {
        const family = this.source.union(owner);
        if (family === null) {
            return null;
        }
        const count = this.unionCount(owner);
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
        return owner === null ? null : rank(this.layoutsOpen, this.groups.layout(owner).position, position);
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

    member(id: InstanceId, owner: TypeId): boolean {
        const size = this.shapes.at(this.groups.layout(owner).position);
        return size === 1 || this.calls.at(this.groups.routine(id).position) === size;
    }
    releaseParameter(program: Program, layout: Layout, owner: TypeId): uint32 | null {
        const direct = directRelease(program, layout, owner);
        return direct === null ? null : this.variable(owner, null, direct);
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
        return this.shapes.at(this.groups.layout(type).position) > 1;
    }
}
