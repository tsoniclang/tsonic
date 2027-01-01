import { Bounds, slotOf, staticCall } from "./bounds.js";
import type { EndPlan } from "./ends.js";
import { type FieldNames, fieldName } from "./class.js";
import { concat, decimal } from "../platform/format.js";
import { tagged } from "./union.js";
import { optionalPayload } from "@program/types/type-contents";
import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { type borrow, Error, is, move, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host, type SelectedBody } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/control/select";
import type { Definitions, Representatives } from "@program/targets/definitions";
import { kindCallable, kindInterface, kindList, kindNominal, kindSlice, kindUnion } from "@types/domains/domains";
import { ClassType, Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";
import type { Boxes } from "./box.js";
import { pointer, viewAddress, wholeRead } from "./loan.js";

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
    if (kind.same(kindUnion)) {
        for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
            if (mentions(program, program.types.member(type, i), owner, position)) {
                return true;
            }
        }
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

function corresponding(source: Definitions, type: TypeId, image: TypeId): boolean {
    const binding = source.union(type);
    if (binding === null || rowCount(binding.parameters) === 0) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(binding.parameters); i += 1) {
        if (binding.argument(image, i) === null) {
            return false;
        }
    }
    return true;
}

function supportedChoice(program: Program, source: Definitions, type: TypeId, boxes: Boxes): boolean {
    if (!corresponding(source, type, type)) {
        return false;
    }
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const child = program.types.member(type, i);
        if (boxes.has(child)) {
            return false;
        }
    }
    return true;
}

// Pair the single payload by its role, independently of the order of the arms.
function supportedOpen(program: Program, source: Definitions, open: TypeId, closed: TypeId): boolean {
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
        if (payload === null) {
            return corresponding(source, closed, open);
        }
        const value = optionalPayload(program, closed);
        return value !== null && supportedOpen(program, source, payload, value);
    }
    if ((!kind.same(kindList) && !kind.same(kindNominal)) || !kind.same(program.types.kind(closed))) {
        return false;
    }
    const count = program.types.argumentCount(open);
    if (count !== program.types.argumentCount(closed)) {
        return false;
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        if (!supportedOpen(program, source, program.types.argument(open, i), program.types.argument(closed, i))) {
            return false;
        }
    }
    return true;
}

function supported(program: Program, selection: Selection, source: Definitions, type: TypeId): boolean {
    const layout = program.classLayout(type);
    if (layout === null || layout.form.reference || layout.form.external !== null || program.packed(type) !== null) {
        return false;
    }
    for (let j: uint32 = 0; j < layout.fields.count; j += 1) {
        const field = program.field(program.at(layout.fields, j));
        const open = field.declared;
        if (open === null || !program.types.at(open).open) {
            continue;
        }
        if (!supportedOpen(program, source, open, field.type)) {
            return false;
        }
        if (field.content.owned()) {
            if (selection.facts.contents.containsLoan(field.type)) {
                return false;
            }
        } else if (
            !is<Variable>(program.types.at(open).shape) ||
            !program.types.kind(field.type).same(kindNominal) ||
            program.types.carrier(field.type) !== null ||
            !pointer(program, field.type, field.content)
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
        (!kind.same(kindNominal) && selection.facts.contents.containsLoan(type))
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
    // Select only representable operations before dependent groups are solved.
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        const ref = body.expressionRef(i);
        const requirement = source.requirement(id, ref);
        if (requirement !== null && !staticCall(program, requirement)) {
            return id.position;
        }
        const shape = source.expression(id, ref);
        if (
            shape !== null &&
            program.types.open(shape) &&
            !supportedOpen(program, source, shape, body.expression(ref).type)
        ) {
            return id.position;
        }
    }
    const output = source.result(id);
    const result = body.signature.result;
    if (output !== null && !supportedOpen(program, source, output, result.type)) {
        return id.position;
    }
    if (output !== null && is<Variable>(program.types.at(output).shape) && !result.mode.owned()) {
        const taggedResult = result.mode.read() && program.types.kind(result.type).same(kindUnion);
        if (
            taggedResult
                ? !wholeRead(selection.unions.result(body.number))
                : distinctAccess(program, selection, result.type, result.mode.read())
        ) {
            return id.position;
        }
        key = 1;
    }
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const row = rowAt(body.bindings, i);
        const open = row.declared;
        if (open !== null && !supportedOpen(program, source, open, row.type)) {
            return id.position;
        }
        if (open === null || !is<Variable>(program.types.at(open).shape)) {
            continue;
        }
        const input = formal(body, i);
        const receiver = body.signature.receiver;
        // The save of a borrowed formal is internal to its open expression.
        // It does not impose a second, closed return convention.
        if (
            row.mode.read() &&
            row.declaration === null &&
            !input &&
            (receiver === null || receiver.position !== i) &&
            result.mode.read() &&
            output !== null &&
            open.same(output)
        ) {
            continue;
        }
        if (!row.mode.owned() && distinctAccess(program, selection, row.type, row.mode.read())) {
            return id.position;
        }
        const uniform = row.mode.read() && (input || row.declaration === null);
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
        const next = keys.count() + 2;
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
        const a = program.instance(first).application;
        const b = program.instance(id).application;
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

// Native drop needs no static bound. Shared compares the ordered actions,
// including paths through fields that carry the actual arguments.
function selectedPaths(program: Program, ends: EndPlan, source: Definitions): Uint32Vector {
    let operations = zeros(program.types.count());
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (!program.types.open(type)) {
            operations.replace(i, ends.operation(type));
        }
    }
    return source.releasePaths(operations);
}

// Each argument extends the preceding key. Keep disjoint spaces for a
// concrete exception and a shared implementation.
function extend(keys: mut<PairIndex>, prefix: uint32, path: uint32): uint32 {
    const next = keys.count() + 1;
    return keys.insert(prefix, path, next) ?? next;
}

function layoutKey(program: Program, paths: Uint32Vector, keys: mut<PairIndex>, type: TypeId): uint32 {
    let key = extend(keys, 0, paths.at(type.position));
    if (!tagged(program, type)) {
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            const item = program.types.argument(type, i);
            key = extend(keys, key, paths.at(item.position));
        }
    }
    return program.types.count() + key + 1;
}

function routineKey(program: Program, paths: Uint32Vector, keys: mut<PairIndex>, id: InstanceId, mode: uint32): uint32 {
    if (mode < program.instances()) {
        return mode;
    }
    let key = extend(keys, 0, mode);
    const app = program.instance(id).application;
    const owner = app.owner;
    if (owner !== null) {
        for (let i: uint32 = 0; i < program.types.argumentCount(owner); i += 1) {
            const item = program.types.argument(owner, i);
            key = extend(keys, key, paths.at(item.position));
        }
    }
    for (let i: uint32 = 0; i < app.actuals.count; i += 1) {
        const item = program.at(app.actuals, i);
        key = extend(keys, key, paths.at(item.position));
    }
    return program.instances() + key;
}

// The open storage remains a single definition when only a method
// needs a concrete receiver. The method's implementation names the application.
function refine(
    program: Program,
    selection: Selection,
    source: Definitions,
    layouts: mut<Uint32Vector>,
    paths: Uint32Vector,
): Representatives {
    const initial = routineCounts(source.groups, program.instances());
    let keys = new PairIndex();
    let routes = new PairIndex();
    let bodies = zeros(program.instances());
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        if (initial.at(source.groups.routine(id).position) > 1) {
            const key = convention(program, selection, source, keys, id);
            const final = routineKey(program, paths, routes, id, key);
            bodies.replace(i, final);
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
    readonly ends: borrow<EndPlan, ends>;
    readonly bounds: Bounds;
    readonly source: borrow<Definitions, source>;
    readonly groups: Representatives;
    private readonly routines: Uint32Vector;
    private readonly positions: PairIndex;
    private readonly layouts: Uint32Vector;

    constructor(program: Program, ends: EndPlan, source: Definitions, types: IdList<TypeRow>, exposed: uint32) {
        const selection: borrow<Selection> = ends.selection;
        const paths = selectedPaths(program, ends, source);
        let routes = new PairIndex();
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
                ends.stepGroup(type) !== null ||
                ends.boxes.has(type) ||
                program.implicit(type) !== program.implicit(first) ||
                ends.bitwise(type) !== ends.bitwise(first) ||
                !(tagged(program, type)
                    ? supportedChoice(program, source, type, ends.boxes)
                    : supported(program, selection, source, type))
            ) {
                layouts.replace(type.position, type.position + 1);
            } else {
                const key = layoutKey(program, paths, routes, type);
                layouts.replace(type.position, key);
            }
        }
        const groups = refine(program, selection, source, layouts, paths);
        this.source = source;
        this.layouts = layoutCounts(groups, program.types.count(), types);
        this.routines = routineCounts(groups, program.instances());
        const positions = variation(program, groups);
        this.bounds = new Bounds(program, selection, source, groups, positions);
        this.positions = move(positions);
        this.ends = ends;
        this.groups = move(groups);
    }

    arity(program: Program, type: TypeId): uint32 {
        if (!tagged(program, type)) {
            return program.types.argumentCount(type);
        }
        const binding = this.source.union(type);
        if (binding === null) {
            throw new Error("Missing Rust enum binding");
        }
        return rowCount(binding.parameters);
    }

    argument(program: Program, type: TypeId, image: TypeId, index: uint32): TypeId {
        if (!tagged(program, type)) {
            return program.types.argument(image, index);
        }
        const binding = this.source.union(type);
        const actual = binding === null ? null : binding.argument(image, index);
        if (actual === null) {
            throw new Error("Missing Rust enum argument");
        }
        return actual;
    }

    stored(program: Program, type: TypeId, position: uint32): boolean {
        return this.storage(program, type, position, false);
    }

    orderedStorage(program: Program, type: TypeId, position: uint32): boolean {
        return this.storage(program, type, position, true);
    }

    private storage(program: Program, type: TypeId, position: uint32, ordered: boolean): boolean {
        const layout = program.classLayout(type);
        if (layout === null) {
            return false;
        }
        for (let j: uint32 = 0; j < layout.fields.count; j += 1) {
            const field = program.field(program.at(layout.fields, j));
            const open = field.declared;
            if (ordered && (!field.content.owned() || this.ends.operation(field.type) === 0)) {
                continue;
            }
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
        return this.ends.bitwise(type);
    }
    varying(id: InstanceId, position: uint32): boolean {
        return this.positions.lookup(this.groups.routine(id).position, position) !== null;
    }

    binder(program: Program, id: InstanceId, shape: Variable): uint32 | null {
        if (shape.asked) {
            return null;
        }
        const slot = slotOf(program, id, shape);
        return this.varying(id, slot) ? slot : null;
    }

    generic(id: InstanceId): boolean {
        return this.routines.at(this.groups.routine(id).position) > 1;
    }
    applied(type: TypeId): boolean {
        return this.layouts.at(this.groups.layout(type).position) > 1;
    }
}
