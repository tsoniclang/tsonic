import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/control/select";
import type { Definitions, Representatives } from "@program/targets/definitions";
import { kindCallable, kindInterface, kindList, kindNominal, kindSlice, kindUnion } from "@types/domains/domains";
import { ClassType, Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { Boxes, needsClone, placesOf } from "./box.js";
import { pointer } from "./loan.js";

// Count applications, including the first, without scanning unselected bodies.
function routineCounts(groups: Representatives, size: uint32): Uint32Vector {
    let counts = zeros(size);
    for (let i: uint32 = 0; i < size; i += 1) {
        const first = groups.routine(new Id<InstanceKey>(i)).position;
        const count = counts.at(first);
        counts.replace(first, count + 1);
    }
    return move(counts);
}

function layoutCounts(groups: Representatives, size: uint32, types: IdList<TypeRow>): Uint32Vector {
    let counts = zeros(size);
    for (let i: uint32 = 0; i < types.count(); i += 1) {
        const first = groups.layout(types.at(i)).position;
        const count = counts.at(first);
        counts.replace(first, count + 1);
    }
    return move(counts);
}

// Rust requires every struct parameter to occur in storage. In particular, a
// typed index whose sole field is a number must retain its nominal identity.
function mentions(program: Program, type: TypeId, owner: TypeId, position: uint32): boolean {
    const shape = program.types.at(type).shape;
    if (is<Variable>(shape)) {
        const nominal = program.types.at(owner).shape;
        return (
            !shape.asked &&
            is<ClassType>(nominal) &&
            shape.declaration.same(nominal.declaration) &&
            shape.position === position
        );
    }
    const kind = program.types.kind(type);
    if (kind.same(kindList) || kind.same(kindNominal)) {
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            if (mentions(program, program.types.argument(type, i), owner, position)) {
                return true;
            }
        }
    }
    return false;
}

function parametersUsed(program: Program, type: TypeId): boolean {
    const layout = program.classLayout(type);
    if (layout === null || layout.form.reference) {
        return false;
    }
    for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
        let seen = false;
        for (let j: uint32 = 0; j < layout.fields.count; j += 1) {
            const field = program.field(program.at(layout.fields, j));
            const open = field.declared;
            if (open !== null && mentions(program, open, type, i)) {
                if (!field.content.owned()) {
                    return false;
                }
                seen = true;
            }
        }
        if (!seen) {
            return false;
        }
    }
    return true;
}

function distinctAccess(program: Program, selection: Selection, type: TypeId): boolean {
    const kind = program.types.kind(type);
    return (
        kind.same(kindCallable) ||
        kind.same(kindInterface) ||
        kind.same(kindUnion) ||
        kind.same(kindSlice) ||
        program.types.carrier(type) !== null ||
        selection.facts.contents.containsLoan(type)
    );
}

// A sequence of Rust storage choices is an opaque key to shared. Positions
// below the instance count are reserved for one-off concrete definitions.
function convention(
    program: Program,
    selection: Selection,
    source: Definitions,
    keys: mut<PairIndex>,
    id: InstanceId,
): uint32 {
    const body = selection.body(id.position, new Host());
    let key: uint32 = 0;
    const output = source.result(id);
    const result = body.signature.result;
    if (output !== null && is<Variable>(program.types.at(output).shape) && !result.mode.owned()) {
        if (distinctAccess(program, selection, result.type)) {
            return id.position;
        }
        key = pointer(program, result.type, result.mode) ? 1 : 2;
    }
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const row = rowAt(body.bindings, i);
        const open = row.declared;
        if (open === null || !is<Variable>(program.types.at(open).shape)) {
            continue;
        }
        if (!row.mode.owned() && distinctAccess(program, selection, row.type)) {
            return id.position;
        }
        const address = pointer(program, row.type, row.mode);
        const next = keys.count() + 3;
        const prior = keys.insert(key, address ? 1 : 0, next);
        key = prior === null ? next : prior;
    }
    return program.instances() + key;
}

// If a method needs its concrete receiver, request that split at the
// receiver as well. A split in a callee can expose another such method.
function splitOwners(
    program: Program,
    selection: Selection,
    groups: Representatives,
    sizes: Uint32Vector,
    layouts: mut<Uint32Vector>,
): boolean {
    let changed = false;
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        if (!selection.facts.index.body(i)) {
            continue;
        }
        const id = new Id<InstanceKey>(i);
        const owner = program.instance(id).application.owner;
        if (owner !== null && sizes.at(groups.routine(id).position) === 1 && layouts.at(owner.position) === 0) {
            layouts.replace(owner.position, owner.position + 1);
            changed = true;
        }
    }
    return changed;
}

function refine(
    program: Program,
    selection: Selection,
    source: Definitions,
    layouts: mut<Uint32Vector>,
): Representatives {
    const initial = routineCounts(source.groups, program.instances());
    let keys = new PairIndex();
    let bodies = zeros(program.instances());
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        if (initial.at(source.groups.routine(id).position) > 1) {
            const key = convention(program, selection, source, keys, id);
            bodies.replace(i, key);
        }
    }
    while (true) {
        const groups = source.refine(layouts, bodies);
        const sizes = routineCounts(groups, program.instances());
        if (!splitOwners(program, selection, groups, sizes, layouts)) {
            return move(groups);
        }
    }
}

export class Families {
    readonly source: borrow<Definitions, source>;
    readonly groups: Representatives;
    readonly boxes: Boxes;
    private readonly clones: Uint32Vector;
    private readonly routines: Uint32Vector;
    private readonly layouts: Uint32Vector;

    constructor(program: Program, selection: Selection, source: Definitions, types: IdList<TypeRow>, exposed: uint32) {
        const places = placesOf(program, selection.facts.contents);
        const boxes = new Boxes(places);
        const clones = needsClone(program, selection, places, boxes);
        const initial = layoutCounts(source.groups, program.types.count(), types);
        let layouts = zeros(program.types.count());
        for (let i: uint32 = 0; i < types.count(); i += 1) {
            const type = types.at(i);
            const first = source.groups.layout(type);
            if (initial.at(first.position) < 2) {
                continue;
            }
            if (
                i < exposed ||
                boxes.has(type) ||
                selection.facts.contents.containsLoan(type) ||
                program.implicit(type) !== program.implicit(first) ||
                clones.at(type.position) !== clones.at(first.position) ||
                !parametersUsed(program, type)
            ) {
                layouts.replace(type.position, type.position + 1);
            }
        }
        const groups = refine(program, selection, source, layouts);
        this.source = source;
        this.layouts = layoutCounts(groups, program.types.count(), types);
        this.routines = routineCounts(groups, program.instances());
        this.clones = move(clones);
        this.boxes = move(boxes);
        this.groups = move(groups);
    }

    bitwise(type: TypeId): boolean {
        return this.clones.at(type.position) === 0;
    }
    generic(id: InstanceId): boolean {
        return this.routines.at(this.groups.routine(id).position) > 1;
    }
    applied(type: TypeId): boolean {
        return this.layouts.at(this.groups.layout(type).position) > 1;
    }
}
