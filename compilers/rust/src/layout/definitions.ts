import { carrierWord } from "@types/rows/carrier";
import { EndValue, EndRange, EndOffer } from "@program/targets/control/cleanup";
import { Bounds, receiverSlot, slotOf, staticCall } from "./bounds.js";
import type { EndPlan } from "./ends.js";
import { type FieldNames, fieldTaken } from "./class.js";
import { concat, decimal } from "../platform/format.js";
import { bodyExecutor } from "./driver.js";
import { tagged, arity, argument, readRecord } from "./union.js";
import { optionalPayload } from "@program/types/type-contents";
import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { Cleanup } from "@core/storage/layout";
import { BindingRef } from "@core/bodies/structure";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { ConstructorBody, Host, type SelectedBody } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/publication/select";
import type { Definitions, Representatives } from "@program/targets/definitions";
import {
    kindArray,
    kindApplication,
    kindUnsafeCell,
    kindBlock,
    kindCallable,
    kindRecord,
    kindInterface,
    kindList,
    kindNominal,
    kindSlice,
    kindString,
    kindUnion,
} from "@types/domains/domains";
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
        if (type.same(owner)) {
            return true;
        }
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
    if (
        kind.same(kindList) ||
        kind.same(kindNominal) ||
        kind.same(kindRecord) ||
        kind.same(kindBlock) ||
        kind.same(kindUnsafeCell)
    ) {
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            if (mentions(program, program.types.argument(type, i), owner, position)) {
                return true;
            }
        }
    }
    return false;
}

function corresponding(program: Program, source: Definitions, type: TypeId, image: TypeId): boolean {
    const binding = program.types.kind(type).same(kindRecord) ? source.record(type) : source.union(type);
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
    if (!corresponding(program, source, type, type)) {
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
            return corresponding(program, source, closed, open);
        }
        const value = optionalPayload(program, closed);
        return value !== null && supportedOpen(program, source, payload, value);
    }
    if (kind.same(kindRecord)) {
        return corresponding(program, source, closed, open);
    }
    if (
        (!kind.same(kindList) &&
            !kind.same(kindArray) &&
            !kind.same(kindNominal) &&
            !kind.same(kindBlock) &&
            !kind.same(kindUnsafeCell)) ||
        !kind.same(program.types.kind(closed))
    ) {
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

function supportedRecord(program: Program, selection: Selection, source: Definitions, type: TypeId): boolean {
    const record = source.record(type);
    const fields = program.fieldsOf(type);
    if (record === null || fields === null || !corresponding(program, source, type, type)) {
        return false;
    }
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = program.field(program.at(fields, i));
        const pattern = program.types.argument(record.pattern, i);
        if (
            !supportedOpen(program, source, pattern, field.type) ||
            (program.types.open(pattern) &&
                (!field.content.owned() || selection.facts.contents.containsLoan(field.type)))
        ) {
            return false;
        }
    }
    return true;
}

// Some declared applications have no Rust type constructor. For example
// Word<T> selects a native atomic type, not a generic Atomic<T>. Retain
// that field's actual storage as a further argument of the declaration.
function nativeArgument(program: Program, open: TypeId): boolean {
    if (!program.types.open(open)) {
        return false;
    }
    const shape = program.types.at(open).shape;
    if (is<Variable>(shape)) {
        return shape.asked;
    }
    const kind = program.types.kind(open);
    const carrier = program.types.carrier(open);
    if (carrier !== null && carrier.kind.same(carrierWord)) {
        return true;
    }
    if (kind.same(kindCallable) || kind.same(kindInterface)) {
        return true;
    }
    if (kind.same(kindList) || kind.same(kindBlock) || kind.same(kindUnsafeCell) || kind.same(kindArray)) {
        return nativeArgument(program, program.types.argument(open, 0));
    }
    const payload = optionalPayload(program, open);
    if (payload !== null) {
        return nativeArgument(program, payload);
    }
    // A class, a record and a library type have a named or structural
    // Rust constructor. An application of a type parameter has neither.
    return kind.same(kindApplication);
}

// A nominal field can itself carry opaque native storage. Pass that
// storage as one argument without expanding the field's own layout.
function carriesNative(program: Program, open: TypeId, closed: TypeId): boolean {
    if (!program.types.open(open) || !program.types.kind(open).same(kindNominal)) {
        return false;
    }
    const layout = program.classLayout(closed);
    if (layout === null) {
        return false;
    }
    for (let i: uint32 = 0; i < layout.fields.count; i += 1) {
        const declared = program.field(program.at(layout.fields, i)).declared;
        if (declared !== null && nativeArgument(program, declared)) {
            return true;
        }
    }
    return false;
}

function needsField(body: SelectedBody, field: TypeId): boolean {
    if (is<ConstructorBody>(body.form)) {
        return true;
    }
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        if (body.expression(body.expressionRef(i)).type.same(field)) {
            return true;
        }
    }
    return false;
}

class NativeFields {
    private readonly positions: PairIndex;
    private readonly types: PairIndex;
    private readonly widths: Uint32Vector;

    constructor(program: Program, source: Definitions, types: IdList<TypeRow>, selection: Selection) {
        let positions = new PairIndex();
        let declared = new PairIndex();
        let storage = new PairIndex();
        let widths = zeros(program.types.count());
        for (let i: uint32 = 0; i < types.count(); i += 1) {
            const type = types.at(i);
            if (readRecord(program, source, type)) {
                widths.replace(type.position, program.types.argumentCount(type));
                continue;
            }
            if (program.types.kind(type).same(kindRecord) && supportedRecord(program, selection, source, type)) {
                widths.replace(type.position, arity(program, source, type));
                continue;
            }
            const layout = program.classLayout(type);
            if (layout === null || !program.types.kind(type).same(kindNominal)) {
                continue;
            }
            let width = arity(program, source, type);
            if (width === 0) {
                continue;
            }
            for (let j: uint32 = 0; j < layout.fields.count; j += 1) {
                const field = program.field(program.at(layout.fields, j));
                const open = field.declared;
                if (open === null || (!nativeArgument(program, open) && !carriesNative(program, open, field.type))) {
                    continue;
                }
                const prior = declared.insert(type.position, open.position, width);
                positions.insert(type.position, j, prior ?? width);
                if (prior === null) {
                    storage.insert(type.position, width, field.type.position);
                    width += 1;
                }
            }
            widths.replace(type.position, width);
        }
        this.positions = move(positions);
        this.types = move(storage);
        this.widths = move(widths);
    }

    width(type: TypeId): uint32 {
        return this.widths.at(type.position);
    }

    slot(type: TypeId, field: uint32): uint32 | null {
        return this.positions.lookup(type.position, field);
    }

    argument(type: TypeId, index: uint32): TypeId | null {
        const position = this.types.lookup(type.position, index);
        return position === null ? null : new Id<TypeRow>(position);
    }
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
    const owner = program.instance(id).application.owner;
    const layout = owner === null ? null : program.classLayout(owner);
    if (layout !== null) {
        for (let j: uint32 = 0; j < layout.fields.count; j += 1) {
            const field = program.field(program.at(layout.fields, j));
            const declared = field.declared;
            if (
                declared !== null &&
                (nativeArgument(program, declared) ||
                    (carriesNative(program, declared, field.type) && needsField(body, field.type)))
            ) {
                return id.position + 1;
            }
        }
    }
    let key: uint32 = 0;
    // Select only representable operations before dependent groups are solved.
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        const ref = body.expressionRef(i);
        const requirement = source.requirement(id, ref);
        if (requirement !== null && !staticCall(program, requirement)) {
            return id.position + 1;
        }
        const shape = source.expression(id, ref);
        if (
            shape !== null &&
            program.types.open(shape) &&
            !supportedOpen(program, source, shape, body.expression(ref).type)
        ) {
            return id.position + 1;
        }
    }
    const output = source.result(id);
    const result = body.signature.result;
    if (output !== null && !supportedOpen(program, source, output, result.type)) {
        return id.position + 1;
    }
    if (output !== null && is<Variable>(program.types.at(output).shape) && !result.mode.owned()) {
        const taggedResult = result.mode.read() && program.types.kind(result.type).same(kindUnion);
        if (
            taggedResult
                ? !wholeRead(selection.unions.result(body.number))
                : distinctAccess(program, selection, result.type, result.mode.read())
        ) {
            return id.position + 1;
        }
        key = 1;
    }
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const row = rowAt(body.bindings, i);
        const open = row.declared;
        if (open !== null && !supportedOpen(program, source, open, row.type)) {
            return id.position + 1;
        }
        if (open === null || !is<Variable>(program.types.at(open).shape)) {
            continue;
        }
        const input = formal(body, i);
        const receiver = body.signature.receiver;
        // A return home has no declaration. A temporary can have a hidden one.
        const internal = row.declaration === null || row.temporary;
        // The save of a borrowed formal is internal to its open expression.
        // It does not impose a second, closed return convention.
        if (
            row.mode.read() &&
            internal &&
            !input &&
            (receiver === null || receiver.position !== i) &&
            result.mode.read() &&
            output !== null &&
            open.same(output)
        ) {
            continue;
        }
        if (!row.mode.owned() && distinctAccess(program, selection, row.type, row.mode.read())) {
            return id.position + 1;
        }
        // A slice has its own calling convention. Other parameters can still vary.
        const slice = input && row.mode.read() && program.types.kind(row.type).same(kindString);
        const uniform = row.mode.read() && (input || internal);
        if (
            uniform &&
            (body.canSuspend ||
                selection.facts.index.entry(id) ||
                selection.facts.indirectCaller(body.number) ||
                program.types.kind(row.type).same(kindUnion))
        ) {
            return id.position + 1;
        }
        const address = uniform || pointer(program, row.type, row.mode);
        const next = keys.count() + 2;
        const prior = keys.insert(key, slice ? 2 : address ? 1 : 0, next);
        key = prior === null ? next : prior;
    }
    const executor: uint32 = bodyExecutor(selection, body.number) ? 2 : 1;
    return program.instances() + key * 2 + executor;
}

// Only a difference in substitution can turn a native operation at
// the representative into an explicit end for another family member.
function mixedEnd(ends: EndPlan, a: TypeId, b: TypeId): boolean {
    return !a.same(b) && (ends.operation(a) !== 0 || ends.operation(b) !== 0);
}

// A family can contain a native drop and an infallible release. Its
// parameter then needs the release operation whichever member came first.
class Variation {
    varying: PairIndex;
    cloning: PairIndex;
    explicit: PairIndex;
    places: PairIndex;

    constructor() {
        this.varying = new PairIndex();
        this.cloning = new PairIndex();
        this.explicit = new PairIndex();
        this.places = new PairIndex();
    }

    // Shared compares bindings and fields by position, separately from
    // the arguments. Two arguments can have the same closed type.
    place(this: mut<Variation>, ends: EndPlan, group: uint32, slot: uint32, a: TypeId, b: TypeId): void {
        if (mixedEnd(ends, a, b)) {
            this.places.insert(group, slot, 1);
        }
    }

    compare(this: mut<Variation>, ends: EndPlan, group: uint32, slot: uint32, a: TypeId, b: TypeId): void {
        if (!a.same(b)) {
            this.varying.insert(group, slot, 1);
            if (!ends.bitwise(a) || !ends.bitwise(b)) {
                this.cloning.insert(group, slot, 1);
            }
        }
        if (mixedEnd(ends, a, b)) {
            this.explicit.insert(group, slot, 1);
        }
    }
}

// Only the selected instances of this final group determine the free
// variables of its implementation. A concrete choice in a sibling group
// must never become a type parameter here.
function variation(program: Program, ends: EndPlan, source: Definitions, groups: Representatives): Variation {
    let positions = new Variation();
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        const first = groups.routine(id);
        if (first.same(id)) {
            continue;
        }
        const originalBody = ends.selection.body(first.position, new Host());
        const currentBody = ends.selection.body(id.position, new Host());
        for (let j: uint32 = 0; j < rowCount(originalBody.bindings); j += 1) {
            const binding = rowAt(originalBody.bindings, j);
            if (binding.declared !== null && binding.mode.owned()) {
                positions.place(ends, first.position, j, binding.type, rowAt(currentBody.bindings, j).type);
            }
        }
        const a = program.instance(first).application;
        const b = program.instance(id).application;
        const left = a.owner;
        const right = b.owner;
        let offset: uint32 = 0;
        if (left !== null && right !== null) {
            offset = arity(program, source, left);
            for (let j: uint32 = 0; j < offset; j += 1) {
                const original = argument(program, source, left, left, j);
                positions.compare(ends, first.position, j, original, argument(program, source, left, right, j));
            }
        }
        for (let j: uint32 = 0; j < a.actuals.count; j += 1) {
            if (left !== null && receiverSlot(program, source, first, j) !== null) {
                continue;
            }
            positions.compare(ends, first.position, offset + j, program.at(a.actuals, j), program.at(b.actuals, j));
        }
    }
    return move(positions);
}

// A native drop never adds a release trait to a generic parameter. The
// explicit operation determines the bound at a use. Rank affects only the
// representative, after shared has established correspondence.
function rank(program: Program, ends: EndPlan, type: TypeId): uint32 {
    if (!program.implicit(type)) {
        return 0;
    }
    return ends.bitwise(type) ? 2 : 1;
}

function routineRank(program: Program, ends: EndPlan, source: Definitions, id: InstanceId): uint32 {
    const app = program.instance(id).application;
    const owner = app.owner;
    let least: uint32 = 2;
    const offset: uint32 = owner === null ? 0 : arity(program, source, owner);
    for (let i: uint32 = 0; i < offset + app.actuals.count; i += 1) {
        const item =
            owner !== null && i < offset
                ? argument(program, source, owner, owner, i)
                : program.at(app.actuals, i - offset);
        const order = rank(program, ends, item);
        if (order < least) {
            least = order;
        }
    }
    return least;
}

// A method can have a more specific representation than its receiver.
function refine(
    program: Program,
    ends: EndPlan,
    source: Definitions,
    layouts: Uint32Vector,
    ranks: Uint32Vector,
): Representatives {
    const initial = routineCounts(source.groups, program.instances());
    let keys = new PairIndex();
    let bodies = zeros(program.instances());
    let preferences = zeros(program.instances());
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        if (initial.at(source.groups.routine(id).position) > 1) {
            const key = convention(program, ends.selection, source, keys, id);
            bodies.replace(i, key);
            const order = routineRank(program, ends, source, id);
            preferences.replace(i, order);
        }
    }
    return source.refine(layouts, bodies, ranks, preferences);
}

function representationGroups(
    program: Program,
    ends: EndPlan,
    source: Definitions,
    types: IdList<TypeRow>,
    exposed: uint32,
): Representatives {
    const selection: borrow<Selection> = ends.selection;
    let ranks = zeros(program.types.count());
    const initial = layoutCounts(source.groups, program.types.count(), types);
    let layouts = zeros(program.types.count());
    for (let i: uint32 = 0; i < types.count(); i += 1) {
        const type = types.at(i);
        const first = source.groups.layout(type);
        if (initial.at(first.position) < 2) {
            continue;
        }
        const kind = program.types.kind(type);
        if (!kind.same(kindRecord) && !kind.same(kindUnion)) {
            const order = rank(program, ends, type);
            ranks.replace(type.position, order);
            continue;
        }
        if (readRecord(program, source, type)) {
            continue;
        }
        const record = kind.same(kindRecord);
        if (
            i < exposed ||
            (!record && ends.stepGroup(type) !== null) ||
            ends.boxes.has(type) ||
            (!program.types.kind(type).same(kindRecord) &&
                (program.implicit(type) !== program.implicit(first) || ends.bitwise(type) !== ends.bitwise(first))) ||
            !(tagged(program, type)
                ? supportedChoice(program, source, type, ends.boxes)
                : supportedRecord(program, selection, source, type))
        ) {
            layouts.replace(type.position, type.position + 1);
        } else {
            const key: uint32 = record ? 0 : program.types.count() + ends.operation(type) + 1;
            layouts.replace(type.position, key);
            const order = rank(program, ends, type);
            ranks.replace(type.position, order);
        }
    }
    return refine(program, ends, source, layouts, ranks);
}

// A single element may have an ordinary Rust destructor even when its
// container must explicitly visit every live member in reverse order.
function orderedElement(
    program: Program,
    ends: EndPlan,
    source: Definitions,
    id: InstanceId,
    position: uint32,
): boolean {
    const body = ends.selection.body(id.position, new Host());
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const binding = rowAt(body.bindings, i);
        const open = binding.declared;
        if (open === null || !binding.mode.owned() || ends.operation(binding.type) === 0) {
            continue;
        }
        const kind = program.types.kind(open);
        if (!kind.same(kindList) && !kind.same(kindArray)) {
            continue;
        }
        const item = program.types.at(program.types.argument(open, 0)).shape;
        if (is<Variable>(item) && !item.asked && slotOf(program, source, id, item) === position) {
            return true;
        }
    }
    return false;
}

function releaseOwners(program: Program, ends: EndPlan, groups: Representatives, types: IdList<TypeRow>): Uint32Vector {
    let receivers = zeros(program.types.count());
    let seen = new PairIndex();
    let conventions = new PairIndex();
    let records = new PairIndex();
    for (let i: uint32 = 0; i < types.count(); i += 1) {
        const type = types.at(i);
        if (program.types.kind(type).same(kindRecord) && ends.stepGroup(type) === null && ends.operation(type) !== 0) {
            records.insert(groups.layout(type).position, ends.operation(type), type.position);
        }
    }
    for (let i: uint32 = 0; i < types.count(); i += 1) {
        const type = types.at(i);
        const owner = groups.layout(type);
        if (program.types.kind(type).same(kindRecord) && ends.operation(type) !== 0) {
            const ordinary = records.lookup(owner.position, ends.operation(type));
            // Keep the queue-specific operation even if release can use the ordinary fields.
            const shared = ends.descendingField(type) === null ? ordinary : null;
            receivers.replace(type.position, shared ?? type.position);
            continue;
        }
        const cleanup = program.cleanup(type);
        const hook = is<Cleanup>(cleanup) ? cleanup.hook : null;
        const native = hook !== null && ends.nativeEnd(type);
        const receiver: uint32 = hook === null || native ? 0 : groups.routine(hook).position + 1;
        const effect: uint32 = !ends.ends(type) ? 0 : native ? 1 : ends.releasing.throws(type) ? 3 : 2;
        const operation: uint32 = ends.caller(type) ? effect + 4 : effect;
        const key = conventions.count();
        const existing = conventions.insert(receiver, operation, key);
        const prior = seen.insert(owner.position, existing ?? key, type.position);
        receivers.replace(type.position, prior ?? type.position);
    }
    return move(receivers);
}

function layoutVariation(
    program: Program,
    ends: EndPlan,
    source: Definitions,
    receivers: Uint32Vector,
    types: IdList<TypeRow>,
): Variation {
    let slots = new Variation();
    for (let i: uint32 = 0; i < types.count(); i += 1) {
        const current = types.at(i);
        const first = new Id<TypeRow>(receivers.at(current.position));
        if (first.same(current)) {
            continue;
        }
        const width = arity(program, source, first);
        for (let j: uint32 = 0; j < width; j += 1) {
            const original = argument(program, source, first, first, j);
            slots.compare(ends, first.position, j, original, argument(program, source, first, current, j));
        }
        const left = program.fieldsOf(first);
        const right = program.fieldsOf(current);
        if (left !== null && right !== null) {
            for (let j: uint32 = 0; j < left.count; j += 1) {
                const field = program.field(program.at(left, j));
                if (field.content.owned()) {
                    slots.place(ends, first.position, j, field.type, program.field(program.at(right, j)).type);
                }
            }
        }
    }
    return move(slots);
}

// Rust requires a Drop implementation for the entire declared receiver.
// A fixed argument or a method-only bound requires a consuming end instead.
function needsExplicitHook(
    program: Program,
    ends: EndPlan,
    source: Definitions,
    positions: Variation,
    hook: InstanceId,
): boolean {
    const owner = program.instance(hook).application.owner;
    if (owner === null) {
        return false;
    }
    const width = arity(program, source, owner);
    for (let j: uint32 = 0; j < width; j += 1) {
        const actual = argument(program, source, owner, owner, j);
        if (
            positions.varying.lookup(hook.position, j) === null ||
            positions.explicit.lookup(hook.position, j) !== null ||
            ends.operation(actual) !== 0 ||
            (ends.ends(actual) && orderedElement(program, ends, source, hook, j))
        ) {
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
    private readonly routinesBySlot: Variation;
    private readonly layouts: Uint32Vector;
    private readonly nativeFields: NativeFields;

    private readonly receivers: Uint32Vector;
    private readonly layoutsBySlot: Variation;

    constructor(program: Program, ends: mut<EndPlan>, source: Definitions, types: IdList<TypeRow>, exposed: uint32) {
        let groups = representationGroups(program, ends, source, types, exposed);
        let positions = variation(program, ends, source, groups);
        let counts = layoutCounts(groups, program.types.count(), types);
        while (true) {
            let changed = false;
            let consuming = zeros(program.types.count());
            for (let i: uint32 = 0; i < types.count(); i += 1) {
                const type = types.at(i);
                if (ends.operation(type) === 1) {
                    consuming.replace(groups.layout(type).position, 1);
                }
            }
            for (let i: uint32 = 0; i < types.count(); i += 1) {
                const type = types.at(i);
                if (
                    !ends.nativeEnd(type) ||
                    (counts.at(groups.layout(type).position) < 2 && arity(program, source, type) === 0)
                ) {
                    continue;
                }
                const cleanup = program.cleanup(type);
                const hook = is<Cleanup>(cleanup) ? cleanup.hook : null;
                if (
                    hook !== null &&
                    (consuming.at(groups.layout(type).position) !== 0 ||
                        needsExplicitHook(program, ends, source, positions, groups.routine(hook)))
                ) {
                    ends.requireHook(type);
                    changed = true;
                }
            }
            if (!changed) {
                break;
            }
            ends.propagate();
            groups = representationGroups(program, ends, source, types, exposed);
            positions = variation(program, ends, source, groups);
            counts = layoutCounts(groups, program.types.count(), types);
        }
        this.source = source;
        this.layouts = move(counts);
        this.nativeFields = new NativeFields(program, source, types, ends.selection);
        this.receivers = releaseOwners(program, ends, groups, types);
        this.layoutsBySlot = layoutVariation(program, ends, source, this.receivers, types);
        this.routines = routineCounts(groups, program.instances());
        this.bounds = new Bounds(program, ends, source, groups, positions.varying);
        this.routinesBySlot = move(positions);
        this.ends = ends;
        this.groups = move(groups);
    }

    orderedElement(program: Program, id: InstanceId, position: uint32): boolean {
        const first = this.groups.routine(id);
        return (
            this.routinesBySlot.explicit.lookup(first.position, position) !== null ||
            orderedElement(program, this.ends, this.source, first, position)
        );
    }

    // A marker distinguishes two applications without holding a value.
    // A method may still consume the argument or forward it to a callee.
    usesOwnerArgument(program: Program, id: InstanceId, position: uint32): boolean {
        const owner = program.instance(id).application.owner;
        if (owner === null || position >= this.arity(program, owner) || this.stored(program, owner, position)) {
            return true;
        }
        const sites = this.source.operations(id);
        for (let i: uint32 = 0; i < rowCount(sites.ends); i += 1) {
            const end = rowAt(sites.ends, i);
            const root = is<EndValue>(end)
                ? end.value.root
                : is<EndRange>(end)
                  ? end.source
                  : is<EndOffer>(end)
                    ? end.value
                    : end.binding;
            if (is<BindingRef>(root)) {
                const open = this.source.binding(id, root);
                if (open !== null && mentions(program, open, owner, position)) {
                    return true;
                }
            }
        }
        for (let i: uint32 = 0; i < rowCount(sites.calls); i += 1) {
            const call = this.source.call(id, rowAt(sites.calls, i));
            if (call === null) {
                continue;
            }
            const receiver = call.owner;
            if (receiver !== null && mentions(program, receiver, owner, position)) {
                return true;
            }
            for (let j: uint32 = 0; j < call.actuals.count; j += 1) {
                if (mentions(program, program.types.argument(call.actuals, j), owner, position)) {
                    return true;
                }
            }
        }
        return false;
    }

    nativeBinding(body: SelectedBody, ref: BindingRef): boolean {
        const id = body.id;
        return (
            this.ends.nativeEnd(body.binding(ref).type) &&
            (!is<Id<InstanceKey>>(id) ||
                this.routinesBySlot.places.lookup(this.groups.routine(id).position, ref.position) === null)
        );
    }

    releaseOwner(owner: TypeId): TypeId {
        return new Id<TypeRow>(this.receivers.at(owner.position));
    }

    nativeField(owner: TypeId, position: uint32, field: TypeId): boolean {
        return (
            this.ends.nativeEnd(field) &&
            this.layoutsBySlot.places.lookup(this.releaseOwner(owner).position, position) === null
        );
    }

    fixedRelease(program: Program, owner: TypeId, position: uint32): boolean {
        if (this.ends.nativeEnd(owner)) {
            return false;
        }
        if (program.types.kind(owner).same(kindRecord)) {
            if (this.ends.stepGroup(owner) !== null) {
                return true;
            }
            if (this.ends.operation(this.argument(program, owner, owner, position)) !== 0) {
                return false;
            }
        }
        const cleanup = program.cleanup(owner);
        const hook = is<Cleanup>(cleanup) ? cleanup.hook : null;
        if (hook !== null) {
            return !this.varying(hook, position);
        }
        return this.layoutsBySlot.varying.lookup(this.releaseOwner(owner).position, position) === null;
    }

    arity(program: Program, type: TypeId): uint32 {
        return arity(program, this.source, type);
    }

    argument(program: Program, type: TypeId, image: TypeId, index: uint32): TypeId {
        return argument(program, this.source, type, image, index);
    }

    width(program: Program, type: TypeId): uint32 {
        const width = this.nativeFields.width(type);
        return width === 0 ? this.arity(program, type) : width;
    }

    fieldSlot(type: TypeId, field: uint32): uint32 | null {
        return this.nativeFields.slot(type, field);
    }

    storageArgument(program: Program, type: TypeId, index: uint32): TypeId {
        const field = this.nativeFields.argument(type, index);
        return field === null ? this.argument(program, type, type, index) : field;
    }

    stored(program: Program, type: TypeId, position: uint32): boolean {
        return position >= this.arity(program, type) || this.storage(program, type, position, false);
    }

    nestedEnd(program: Program, owner: TypeId, position: uint32): boolean {
        const layout = program.classLayout(owner);
        if (layout === null || this.nativeFields.slot(owner, position) !== null) {
            return false;
        }
        const field = program.field(program.at(layout.fields, position));
        const open = field.declared;
        const group = this.ends.releasing.group(owner);
        const next = this.ends.releasing.group(field.type);
        return (
            open !== null &&
            program.types.open(open) &&
            program.types.kind(open).same(kindNominal) &&
            field.content.owned() &&
            this.ends.ends(field.type) &&
            !this.nativeField(owner, position, field.type) &&
            this.applied(field.type) &&
            (group === null || next === null || group !== next)
        );
    }

    orderedStorage(program: Program, type: TypeId, position: uint32): boolean {
        return this.storage(program, type, position, true);
    }

    private storage(program: Program, type: TypeId, position: uint32, ordered: boolean): boolean {
        const layout = program.classLayout(type);
        if (layout === null) {
            const record = this.source.record(type);
            if (record === null) {
                return false;
            }
            if (!ordered) {
                return true;
            }
            const slot = rowAt(record.parameters, position).type;
            for (let i: uint32 = 0; i < program.types.argumentCount(record.pattern); i += 1) {
                if (
                    program.types.fieldAccess(record.pattern, i).owned() &&
                    mentions(program, program.types.argument(record.pattern, i), slot, position)
                ) {
                    return (
                        this.layoutsBySlot.explicit.lookup(this.releaseOwner(type).position, position) !== null ||
                        this.ends.operation(this.argument(program, type, type, position)) !== 0
                    );
                }
            }
            return false;
        }
        for (let j: uint32 = 0; j < layout.fields.count; j += 1) {
            const field = program.field(program.at(layout.fields, j));
            const open = field.declared;
            if (
                ordered &&
                (!field.content.owned() ||
                    !this.ends.ends(field.type) ||
                    this.nativeField(type, j, field.type) ||
                    this.nestedEnd(program, type, j))
            ) {
                continue;
            }
            if (open !== null && this.nativeFields.slot(type, j) === null && mentions(program, open, type, position)) {
                return true;
            }
        }
        return false;
    }

    marker(program: Program, fields: FieldNames, type: TypeId): string | null {
        if (!this.applied(type) || program.types.kind(type).same(kindRecord)) {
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
        return this.routinesBySlot.varying.lookup(this.groups.routine(id).position, position) !== null;
    }

    needsClone(id: InstanceId, position: uint32): boolean {
        return this.routinesBySlot.cloning.lookup(this.groups.routine(id).position, position) !== null;
    }

    binder(program: Program, id: InstanceId, shape: Variable): uint32 | null {
        if (shape.asked) {
            return null;
        }
        const slot = slotOf(program, this.source, id, shape);
        return this.varying(id, slot) ? slot : null;
    }

    generic(id: InstanceId): boolean {
        return this.routines.at(this.groups.routine(id).position) > 1;
    }
    applied(type: TypeId): boolean {
        return this.nativeFields.width(type) !== 0 || this.layouts.at(this.groups.layout(type).position) > 1;
    }
}
