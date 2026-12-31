import { type FieldNames, fieldName } from "./class.js";
import { concat, decimal } from "../platform/format.js";
import { optionalPayload } from "@program/types/type-contents";
import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host, type SelectedBody } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/control/select";
import type { Definitions, Representatives } from "@program/targets/definitions";
import { kindCallable, kindInterface, kindList, kindNominal, kindSlice, kindUnion } from "@types/domains/domains";
import { ClassType, Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { Boxes, needsClone, placesOf } from "./box.js";
import { pointer, viewAddress } from "./loan.js";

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
    const payload = optionalPayload(program, type);
    if (payload !== null) {
        return mentions(program, payload, owner, position);
    }
    if (kind.same(kindList) || kind.same(kindNominal)) {
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            if (mentions(program, program.types.argument(type, i), owner, position)) {
                return true;
            }
        }
    }
    return false;
}

// Pair the single payload by its role, independently of the order of the arms.
function supportedOpen(program: Program, open: TypeId, closed: TypeId): boolean {
    if (!program.types.at(open).open) {
        return true;
    }
    const shape = program.types.at(open).shape;
    if (is<Variable>(shape)) {
        return !shape.asked;
    }
    const kind = program.types.kind(open);
    if (kind.same(kindUnion)) {
        const payload = optionalPayload(program, open);
        const value = optionalPayload(program, closed);
        return payload !== null && value !== null && supportedOpen(program, payload, value);
    }
    if ((!kind.same(kindList) && !kind.same(kindNominal)) || !kind.same(program.types.kind(closed))) {
        return false;
    }
    const count = program.types.argumentCount(open);
    if (count !== program.types.argumentCount(closed)) {
        return false;
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        if (!supportedOpen(program, program.types.argument(open, i), program.types.argument(closed, i))) {
            return false;
        }
    }
    return true;
}

function supported(program: Program, selection: Selection, type: TypeId): boolean {
    const layout = program.classLayout(type);
    if (layout === null || layout.form.reference || layout.form.external !== null || program.packed(type) !== null) {
        return false;
    }
    for (let j: uint32 = 0; j < layout.fields.count; j += 1) {
        const field = program.field(program.at(layout.fields, j));
        const open = field.declared;
        if (
            open !== null &&
            program.types.at(open).open &&
            (!field.content.owned() ||
                selection.facts.contents.containsLoan(field.type) ||
                !supportedOpen(program, open, field.type))
        ) {
            return false;
        }
    }
    return true;
}

function formal(body: SelectedBody, position: uint32): boolean {
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        if (rowAt(body.signature.parameters, i).position === position) {
            return true;
        }
    }
    return false;
}

function distinctAccess(program: Program, selection: Selection, type: TypeId, read: boolean): boolean {
    const kind = program.types.kind(type);
    return (
        kind.same(kindCallable) ||
        kind.same(kindInterface) ||
        (read && kind.same(kindUnion) && (optionalPayload(program, type) === null || viewAddress(program, type))) ||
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
    if (output !== null && !supportedOpen(program, output, result.type)) {
        return id.position;
    }
    if (output !== null && is<Variable>(program.types.at(output).shape) && !result.mode.owned()) {
        if (distinctAccess(program, selection, result.type, result.mode.read())) {
            return id.position;
        }
        key = pointer(program, result.type, result.mode) ? 1 : 2;
    }
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const row = rowAt(body.bindings, i);
        const open = row.declared;
        if (open !== null && !supportedOpen(program, open, row.type)) {
            return id.position;
        }
        if (open === null || !is<Variable>(program.types.at(open).shape)) {
            continue;
        }
        if (!row.mode.owned() && distinctAccess(program, selection, row.type, row.mode.read())) {
            return id.position;
        }
        const uniform = row.mode.read() && formal(body, i);
        if (
            uniform &&
            (body.canSuspend ||
                selection.facts.index.entry(id) ||
                selection.facts.indirectCaller(body.number) ||
                program.types.kind(row.type).same(kindUnion))
        ) {
            return id.position;
        }
        const address = uniform || pointer(program, row.type, row.mode);
        const next = keys.count() + 3;
        const prior = keys.insert(key, address ? 1 : 0, next);
        key = prior === null ? next : prior;
    }
    return program.instances() + key;
}

// Only the selected instances of this final group determine the free
// variables of its implementation. A concrete choice in a sibling group
// must never become a type parameter here.
function variation(program: Program, groups: Representatives): PairIndex {
    let positions = new PairIndex();
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        const first = groups.routine(id);
        if (first.same(id)) {
            continue;
        }
        const a: borrow<InstanceKey> = program.instance(first).application;
        const b: borrow<InstanceKey> = program.instance(id).application;
        const left = a.owner;
        const right = b.owner;
        let offset: uint32 = 0;
        if (left !== null && right !== null) {
            offset = program.types.argumentCount(left);
            for (let j: uint32 = 0; j < offset; j += 1) {
                if (!program.types.argument(left, j).same(program.types.argument(right, j))) {
                    positions.insert(first.position, j, 1);
                }
            }
        }
        for (let j: uint32 = 0; j < a.actuals.count; j += 1) {
            if (!program.at(a.actuals, j).same(program.at(b.actuals, j))) {
                positions.insert(first.position, offset + j, 1);
            }
        }
    }
    return move(positions);
}

// The open storage remains a single definition when only a method
// needs a concrete receiver. The method's implementation names the application.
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
    return source.refine(layouts, bodies);
}

function fieldTaken(program: Program, fields: FieldNames, type: TypeId, name: string): boolean {
    const layout = program.classLayout(type);
    if (layout === null) {
        return false;
    }
    for (let i: uint32 = 0; i < layout.fields.count; i += 1) {
        if (fieldName(program, fields, type, i) === name) {
            return true;
        }
    }
    return false;
}

export class Families {
    readonly source: borrow<Definitions, source>;
    readonly groups: Representatives;
    readonly boxes: Boxes;
    private readonly clones: Uint32Vector;
    private readonly routines: Uint32Vector;
    private readonly positions: PairIndex;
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
                program.implicit(type) !== program.implicit(first) ||
                clones.at(type.position) !== clones.at(first.position) ||
                !supported(program, selection, type)
            ) {
                layouts.replace(type.position, type.position + 1);
            }
        }
        const groups = refine(program, selection, source, layouts);
        this.source = source;
        this.layouts = layoutCounts(groups, program.types.count(), types);
        this.routines = routineCounts(groups, program.instances());
        this.positions = variation(program, groups);
        this.clones = move(clones);
        this.boxes = move(boxes);
        this.groups = move(groups);
    }

    stored(program: Program, type: TypeId, position: uint32): boolean {
        const layout = program.classLayout(type);
        if (layout === null) {
            return false;
        }
        for (let j: uint32 = 0; j < layout.fields.count; j += 1) {
            const field = program.field(program.at(layout.fields, j));
            const open = field.declared;
            if (open !== null && mentions(program, open, type, position)) {
                return true;
            }
        }
        return false;
    }

    marker(program: Program, fields: FieldNames, type: TypeId): string | null {
        if (!this.applied(type)) {
            return null;
        }
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            if (this.stored(program, type, i)) {
                continue;
            }
            let word = "marker";
            let suffix: uint32 = 2;
            while (fieldTaken(program, fields, type, word)) {
                word = concat("marker_", decimal(suffix));
                suffix += 1;
            }
            return word;
        }
        return null;
    }

    bitwise(type: TypeId): boolean {
        return this.clones.at(type.position) === 0;
    }
    varying(id: InstanceId, position: uint32): boolean {
        return this.positions.lookup(this.groups.routine(id).position, position) !== null;
    }

    binder(program: Program, id: InstanceId, shape: Variable): uint32 | null {
        if (shape.asked) {
            return null;
        }
        const owner = program.instance(id).application.owner;
        let slot = shape.position;
        if (owner !== null) {
            const nominal = program.types.at(owner).shape;
            if (!is<ClassType>(nominal) || !shape.declaration.same(nominal.declaration)) {
                slot += program.types.argumentCount(owner);
            }
        }
        return this.varying(id, slot) ? slot : null;
    }

    generic(id: InstanceId): boolean {
        return this.routines.at(this.groups.routine(id).position) > 1;
    }
    applied(type: TypeId): boolean {
        return this.layouts.at(this.groups.layout(type).position) > 1;
    }
}
