import { carrierWord } from "@types/rows/carrier";
import { EndValue, EndRange, EndOffer } from "@program/targets/control/cleanup";
import { classSubject, routineSubject } from "@program/targets/parameters/subject";
import { Bounds, Variation, NativeRequirements } from "./bounds.js";
import type { EndPlan } from "./ends.js";
import { type FieldNames, fieldTaken } from "./class.js";
import { concat, decimal } from "../platform/format.js";
import type { Requirements } from "@program/targets/needs/carry";
import type { Groups } from "@program/targets/needs/groups";
import type { WrittenDefinitions } from "@program/targets/needs/supply";
import type { Needs } from "@program/targets/needs/sites";
import type { Range } from "@program/targets/needs/range";
import { type Language, Part, Supply } from "@program/targets/needs/answers";
import {
    type Need,
    type NeedId,
    type Answer,
    type Rule,
    Rules,
    FieldSite,
    Native,
    Parameter,
    Shape,
    Copy,
    End as EndNeed,
} from "@program/targets/needs/need";
import { arity, argument, readRecord } from "./union.js";
import { optionalPayload } from "@program/types/type-contents";
import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { Cleanup } from "@core/storage/layout";
import { BindingRef } from "@core/bodies/structure";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount, appendRow, createList } from "@platform/list";
import type { Program } from "@program/rows/program";
import { ConstructorBody, Host, type SelectedBody } from "@program/targets/control/bodies";
import type { Written } from "@program/targets/publication/written";
import type { Selection } from "@program/targets/publication/select";
import type { Definitions } from "@program/targets/definitions";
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
    kindUnion,
} from "@types/domains/domains";
import { StaticCalculation, Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";
import type { Boxes } from "./box.js";

// An expression in an array type has to be expressible at the type level.
// Do not promote operands of the expression, or the same calculation read
// only as a value in another definition.
export class NativeForms implements Language {
    private readonly program: borrow<Program, program>;
    private readonly names: Rules;
    private readonly length: Id<Rule>;
    private readonly extents: PairIndex;

    constructor(program: Program, needs: Needs) {
        let rules = new Rules();
        this.length = rules.add("A computed length");
        this.names = move(rules);
        this.program = program;
        let extents = new PairIndex();
        for (let i: uint32 = 0; i < needs.count(); i += 1) {
            const use = needs.at(new Id<Need>(i));
            if (is<Shape>(use.fact) && program.types.kind(use.subject).same(kindArray)) {
                const length = program.types.extent(use.subject);
                if (is<StaticCalculation>(program.types.at(length).shape) && program.types.open(length)) {
                    extents.insert(use.own.position, length.position, 1);
                }
            }
        }
        this.extents = move(extents);
    }

    rules(): borrow<Rules, this> {
        return this.names;
    }

    answer(need: Need, _range: Range): Answer {
        if (is<Shape>(need.fact) && this.extents.lookup(need.own.position, need.subject.position) !== null) {
            return new Parameter(this.length);
        }
        return new Native();
    }

    onClass(need: Need): boolean {
        for (let i: uint32 = 0; i < rowCount(need.sites); i += 1) {
            if (is<FieldSite>(rowAt(need.sites, i).at)) {
                return true;
            }
        }
        return false;
    }

    supply(id: NeedId, need: Need, subject: TypeId, grows: boolean): Supply {
        const program: borrow<Program> = this.program;
        const kind = program.types.kind(subject);
        let parts = createList<Part>();
        if (is<Shape>(need.fact)) {
            if (is<StaticCalculation>(program.types.at(subject).shape)) {
                appendRow(parts, new Part(id, null, this.onClass(need)));
            }
        } else if (is<EndNeed>(need.fact) || is<Copy>(need.fact)) {
            const element =
                kind.same(kindList) || kind.same(kindArray) || optionalPayload(this.program, subject) !== null;
            if (element) {
                appendRow(parts, new Part(id, 0, false));
            } else if (!grows && !kind.same(kindNominal)) {
                appendRow(parts, new Part(id, null, false));
            }
        }
        return new Supply(0, move(parts));
    }
}

function layoutCounts(groups: Groups, size: uint32, types: IdList<TypeRow>): Uint32Vector {
    let counts = zeros(size);
    for (let i: uint32 = 0; i < types.count(); i += 1) {
        const first = groups.type(types.at(i)).position;
        const count = counts.at(first);
        counts.replace(first, count + 1);
    }
    return move(counts);
}

// Rust requires every struct parameter to occur in storage. In particular, a
// typed index whose sole field is a number must retain its nominal identity.
// A structural alias uses the identity of its open variables, which may
// have different declarations and coincident actual types.
function includesSlot(program: Program, type: TypeId, slot: TypeId): boolean {
    if (type.same(slot)) {
        return true;
    }
    if (!program.types.open(type) || is<Variable>(program.types.at(type).shape)) {
        return false;
    }
    const union = program.types.kind(type).same(kindUnion);
    const count = union ? program.types.memberCount(type) : program.types.argumentCount(type);
    for (let i: uint32 = 0; i < count; i += 1) {
        const child = union ? program.types.member(type, i) : program.types.argument(type, i);
        if (includesSlot(program, child, slot)) {
            return true;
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

// Binder positions come from the declaration, even for a single use.
// Physical end and copy choices still have to cover all applications.
function variation(program: Program, ends: EndPlan, source: Definitions, requirements: Requirements): Variation {
    const groups = requirements.groups();
    const written: borrow<Written> = requirements.declared().written;
    let positions = new Variation();
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        if (!ends.selection.facts.index.body(i)) {
            continue;
        }
        const id = new Id<InstanceKey>(i);
        const first = groups.instance(id);
        const terms = routineSubject(program, ends.selection, id);
        const body = written.body(ends.selection, written.form(id));
        const current = ends.selection.body(i, new Host());
        for (let j: uint32 = 0; j < terms.count; j += 1) {
            if (terms.alias(program, j) === null) {
                positions.varying.insert(first.position, j, 1);
                if (!ends.bitwise(terms.actual(program, j))) {
                    positions.cloning.insert(first.position, j, 1);
                }
            }
        }
        if (first.same(id)) {
            continue;
        }
        const original = ends.selection.body(first.position, new Host());
        for (let j: uint32 = 0; j < rowCount(body.bindings); j += 1) {
            const binding = rowAt(body.bindings, j);
            if (binding.declared === null || !binding.mode.owned()) {
                continue;
            }
            const ref = new BindingRef(body.owner, j);
            const left = written.binding(first, ref);
            const right = written.binding(id, ref);
            if (left !== null && right !== null) {
                positions.place(ends, first.position, j, original.binding(left).type, current.binding(right).type);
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
            if (left !== null && routineSubject(program, ends.selection, first).alias(program, offset + j) !== null) {
                continue;
            }
            positions.compare(ends, first.position, offset + j, program.at(a.actuals, j), program.at(b.actuals, j));
        }
    }
    return move(positions);
}

function releaseOwners(program: Program, ends: EndPlan, groups: Groups, types: IdList<TypeRow>): Uint32Vector {
    let receivers = zeros(program.types.count());
    let seen = new PairIndex();
    let conventions = new PairIndex();
    // A concrete queue job can use an ordinary end as its public entry
    // point. Another concrete queue is never that ordinary entry point.
    for (let pass: uint32 = 0; pass < 2; pass += 1) {
        const queued = pass !== 0;
        for (let i: uint32 = 0; i < types.count(); i += 1) {
            const type = types.at(i);
            if ((ends.stepGroup(type) !== null && ends.consumingEnd(type)) !== queued) {
                continue;
            }
            const owner = groups.type(type);
            const cleanup = program.cleanup(type);
            const hook = is<Cleanup>(cleanup) ? cleanup.hook : null;
            const native = hook !== null && ends.nativeEnd(type);
            const receiver: uint32 = hook === null || native ? 0 : groups.instance(hook).position + 1;
            const effect: uint32 = !ends.ends(type) ? 0 : native ? 1 : ends.releasing.throws(type) ? 3 : 2;
            const operation: uint32 = ends.caller(type) ? effect + 4 : effect;
            const key = conventions.count();
            const existing = conventions.insert(receiver, operation, key);
            const choice = existing ?? key;
            const prior = queued
                ? seen.lookup(owner.position, choice)
                : seen.insert(owner.position, choice, type.position);
            const shared = queued && ends.descendingField(type) !== null ? null : prior;
            receivers.replace(type.position, shared ?? type.position);
        }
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
            ends.operation(actual) !== 0 ||
            positions.ordered(program, ends, hook, j)
        ) {
            return true;
        }
    }
    return false;
}

// A varying field that never needs an explicit end can stay parametric
// in every implementation, even when a single application needs this trait.
function recordPositions(
    program: Program,
    ends: EndPlan,
    source: Definitions,
    groups: Groups,
    types: IdList<TypeRow>,
): PairIndex {
    let result = new PairIndex();
    for (let i: uint32 = 0; i < types.count(); i += 1) {
        const type = types.at(i);
        if (!program.types.kind(type).same(kindRecord)) {
            continue;
        }
        const owner = groups.type(type);
        if (owner.same(type)) {
            continue;
        }
        const count = arity(program, source, owner);
        for (let j: uint32 = 0; j < count; j += 1) {
            const first = argument(program, source, owner, owner, j);
            const field = argument(program, source, owner, type, j);
            if (!field.same(first)) {
                result.insert(owner.position, j * 2, 1);
            }
            if (ends.operation(first) !== 0 || ends.operation(field) !== 0) {
                result.insert(owner.position, j * 2 + 1, 1);
            }
        }
    }
    return move(result);
}

export class Families {
    readonly ends: borrow<EndPlan, ends>;
    readonly bounds: Bounds;
    readonly source: borrow<Definitions, source>;
    readonly requirements: borrow<Requirements, requirements>;
    readonly written: borrow<WrittenDefinitions, written>;
    private readonly program: borrow<Program, program>;
    private readonly routinesBySlot: Variation;
    private readonly nativeFields: NativeFields;

    private readonly receivers: Uint32Vector;
    private readonly layoutsBySlot: Variation;
    private readonly recordSlots: PairIndex;

    groups(): borrow<Groups, this> {
        return this.requirements.groups();
    }

    constructor(
        program: Program,
        ends: mut<EndPlan>,
        source: Definitions,
        types: IdList<TypeRow>,
        requirements: Requirements,
        written: WrittenDefinitions,
    ) {
        const rules = new NativeRequirements(source, types);
        const groups = requirements.groups();
        const positions = variation(program, ends, source, requirements);
        const counts = layoutCounts(groups, program.types.count(), types);
        while (true) {
            let changed = false;
            let consuming = zeros(program.types.count());
            for (let i: uint32 = 0; i < types.count(); i += 1) {
                const type = types.at(i);
                if (ends.operation(type) === 1) {
                    consuming.replace(groups.type(type).position, 1);
                }
            }
            for (let i: uint32 = 0; i < types.count(); i += 1) {
                const type = types.at(i);
                if (
                    !ends.nativeEnd(type) ||
                    (counts.at(groups.type(type).position) < 2 && arity(program, source, type) === 0)
                ) {
                    continue;
                }
                const cleanup = program.cleanup(type);
                const hook = is<Cleanup>(cleanup) ? cleanup.hook : null;
                if (
                    hook !== null &&
                    (consuming.at(groups.type(type).position) !== 0 ||
                        needsExplicitHook(program, ends, source, positions, groups.instance(hook)))
                ) {
                    ends.requireHook(type);
                    changed = true;
                }
            }
            if (!changed) {
                break;
            }
            ends.propagate();
        }
        this.source = source;
        this.program = program;
        this.requirements = requirements;
        this.written = written;
        this.nativeFields = new NativeFields(program, source, types, ends.selection);
        this.recordSlots = recordPositions(program, ends, source, groups, types);
        this.receivers = releaseOwners(program, ends, groups, types);
        this.layoutsBySlot = layoutVariation(program, ends, source, this.receivers, types);
        this.bounds = new Bounds(program, ends, rules, requirements, positions);
        this.routinesBySlot = move(positions);
        this.ends = ends;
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
                if (open !== null && classSubject(program, owner).names(program, open, position)) {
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
            if (receiver !== null && classSubject(program, owner).names(program, receiver, position)) {
                return true;
            }
            for (let j: uint32 = 0; j < call.actuals.count; j += 1) {
                if (classSubject(program, owner).names(program, program.types.argument(call.actuals, j), position)) {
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
                this.routinesBySlot.places.lookup(this.groups().instance(id).position, ref.position) === null)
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
        if (this.ends.stepGroup(owner) !== null && this.ends.consumingEnd(owner)) {
            return true;
        }
        if (program.types.kind(owner).same(kindRecord)) {
            const layout = this.groups().type(owner).position;
            const varies = this.recordSlots.lookup(layout, position * 2) !== null;
            const native = this.recordSlots.lookup(layout, position * 2 + 1) === null;
            if ((varies && native) || this.ends.operation(this.argument(program, owner, owner, position)) !== 0) {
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
                    includesSlot(program, program.types.argument(record.pattern, i), slot)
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
            if (
                open !== null &&
                this.nativeFields.slot(type, j) === null &&
                classSubject(program, type).names(program, open, position)
            ) {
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
        return this.routinesBySlot.varying.lookup(this.groups().instance(id).position, position) !== null;
    }

    needsClone(id: InstanceId, position: uint32): boolean {
        return this.routinesBySlot.cloning.lookup(this.groups().instance(id).position, position) !== null;
    }

    binder(program: Program, id: InstanceId, open: TypeId): uint32 | null {
        const slot = routineSubject(program, this.ends.selection, id).position(program, open);
        return slot !== null && this.varying(id, slot) ? slot : null;
    }

    generic(id: InstanceId): boolean {
        return routineSubject(this.program, this.ends.selection, id).count !== 0;
    }
    applied(type: TypeId): boolean {
        return this.nativeFields.width(type) !== 0 || arity(this.program, this.source, type) !== 0;
    }
}
