import { plainType } from "./shape.js";
import { kindStaticValue } from "@types/domains/domains";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { is, move, type mut, type origins, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host, ConstructorBody } from "@program/targets/control/bodies";
import { Definitions, type Representatives } from "@program/targets/definitions";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { ownStruct } from "./class.js";
import type { Layout } from "./layout.js";
import { loanForm, loanPointer, loanValue } from "./loan.js";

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

// A path in the index represents the sequence of native requirements so far.
// Zero starts a sequence. An unsupported representation gets its own key.
function step(index: mut<PairIndex>, previous: uint32, part: uint32): uint32 {
    const next = index.count() + 1;
    return index.insert(previous, part, next) ?? next;
}

function argument(program: Program, layout: Layout, type: TypeId): uint32 {
    if (
        layout.reads(type) ||
        layout.changes(type) ||
        program.types.at(type).open ||
        program.types.kind(type).same(kindStaticValue)
    ) {
        return 0;
    }
    return plainType(program, type) ? 1 : program.implicit(type) ? 2 : 3;
}

function layoutKey(program: Program, layout: Layout, index: mut<PairIndex>, type: TypeId): uint32 {
    if (
        !ownStruct(program, type) ||
        program.packed(type) !== null ||
        layout.reads(type) ||
        layout.changes(type) ||
        layout.selected.facts.names.alias(type) !== null
    ) {
        return 0;
    }
    let key = step(index, 0, program.implicit(type) || layout.bits.has(type) ? 1 : 2);
    for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
        const part = argument(program, layout, program.types.argument(type, i));
        if (part === 0) {
            return 0;
        }
        key = step(index, key, part);
    }
    return key;
}

function routineKey(program: Program, layout: Layout, index: mut<PairIndex>, id: InstanceId): uint32 {
    const body = layout.selected.body(id.position, new Host());
    const owner = body.definition.owner;
    const count = rowCount(body.definition.actuals);
    if (owner === null ? count === 0 : count !== 0) {
        return 0;
    }
    let key = step(index, 0, count);
    for (let i: uint32 = 0; i < count; i += 1) {
        const part = argument(program, layout, rowAt(body.definition.actuals, i));
        if (part === 0) {
            return 0;
        }
        key = step(index, key, part);
    }
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const row = rowAt(body.bindings, i);
        const declared = row.declared;
        if (declared === null || !program.types.at(declared).open || row.mode.owned()) {
            continue;
        }
        const form = loanForm(program, row.type, row.mode.mutable());
        if (!form.same(loanPointer) && !form.same(loanValue)) {
            return 0;
        }
        key = step(index, key, form.same(loanValue) ? 1 : layout.loans.keeps(row.type) ? 2 : 3);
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

export class Families {
    readonly source: origins<Definitions, program | layout>;
    readonly groups: Representatives;
    private readonly shapes: Uint32Vector;
    private readonly calls: Uint32Vector;

    constructor(program: Program, layout: Layout, defined: Uint32Vector, visible: Uint32Vector) {
        const source = new Definitions(program, layout.selected);
        const types = program.types.count();
        const bodies = program.instances();
        const shapes = layoutCounts(source.groups, types);
        const calls = routineCounts(source.groups, bodies);
        let layouts = zeros(types);
        let routines = zeros(bodies);
        let paths = new PairIndex();
        for (let i: uint32 = 0; i < types; i += 1) {
            const type = new Id<TypeRow>(i);
            if (shapes.at(source.groups.layout(type).position) < 2) {
                continue;
            }
            let key: uint32 = 0;
            if (defined.at(i) !== 0 && visible.at(i) === 0) {
                key = layoutKey(program, layout, paths, type);
            }
            layouts.replace(i, key === 0 ? i + 1 : types + key);
        }
        for (let i: uint32 = 0; i < bodies; i += 1) {
            const id = new Id<InstanceKey>(i);
            if (calls.at(source.groups.routine(id).position) < 2) {
                continue;
            }
            let key: uint32 = 0;
            if (!layout.demand.entry(id)) {
                key = routineKey(program, layout, paths, id);
            }
            routines.replace(i, key === 0 ? i + 1 : bodies + key);
        }
        let groups = source.refine(layouts, routines);
        while (separateMembers(program, layout, groups, layouts)) {
            groups = source.refine(layouts, routines);
        }
        this.shapes = layoutCounts(groups, types);
        this.calls = routineCounts(groups, bodies);
        this.groups = move(groups);
        this.source = move(source);
    }
    member(id: InstanceId, owner: TypeId): boolean {
        const size = this.shapes.at(this.groups.layout(owner).position);
        return size === 1 || this.calls.at(this.groups.routine(id).position) === size;
    }
    constraint(program: Program, type: TypeId): string {
        return plainType(program, type) ? "ImplicitlyCopyable" : program.implicit(type) ? "Copyable" : "Movable";
    }

    routine(id: InstanceId): boolean {
        return this.calls.at(this.groups.routine(id).position) > 1;
    }
    applied(type: TypeId): boolean {
        return this.shapes.at(this.groups.layout(type).position) > 1;
    }
}
