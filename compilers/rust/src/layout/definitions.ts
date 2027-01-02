import { carrierWord } from "@types/rows/carrier";
import { Atomic, MachineTarget } from "@core/operations/machine";
import { classSubject, routineSubject } from "@program/targets/parameters/subject";
import { Bounds, Variation, NativeRequirements } from "./bounds.js";
import type { EndPlan } from "./ends.js";
import { type FieldNames, fieldTaken } from "./class.js";
import { concat, decimal } from "../platform/format.js";
import type { Requirements } from "@program/targets/needs/carry";
import type { Groups } from "@program/targets/needs/groups";
import type { WrittenDefinitions } from "@program/targets/needs/supply";
import type { Range } from "@program/targets/needs/range";
import { type Language, Part, Supply } from "@program/targets/needs/answers";
import {
    type Fact,
    type Need,
    type NeedId,
    type Answer,
    Rules,
    Call,
    FieldSite,
    Native,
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
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount, appendRow, createList } from "@platform/list";
import type { Program } from "@program/rows/program";
import { type Target, Host, type SelectedBody } from "@program/targets/control/bodies";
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
import { ClassType, StaticCalculation, Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";

// Every admitted answer uses the original binders.
export class NativeForms implements Language {
    private readonly program: borrow<Program, program>;
    private readonly names: Rules;

    constructor(program: Program) {
        this.program = program;
        this.names = new Rules();
    }

    rules(): borrow<Rules, this> {
        return this.names;
    }

    answer(_need: Need, _range: Range): Answer {
        return new Native();
    }

    onClass(need: Need): boolean {
        if (is<Copy>(need.fact)) {
            return false;
        }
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
        const carrier = program.types.carrier(subject);
        const word = carrier !== null && carrier.kind.same(carrierWord);
        const fact: borrow<Fact> = need.fact;
        if (is<Shape>(fact)) {
            if (word || is<StaticCalculation>(program.types.at(subject).shape)) {
                appendRow(parts, new Part(id, null, this.onClass(need)));
            }
        } else if (is<Call>(fact)) {
            const target: borrow<Target> = fact.target;
            if (!grows && word && is<MachineTarget>(target) && is<Atomic>(target.operation)) {
                appendRow(parts, new Part(id, null, false));
            }
        } else if (is<EndNeed>(need.fact) || is<Copy>(need.fact)) {
            const element =
                kind.same(kindList) || kind.same(kindArray) || optionalPayload(this.program, subject) !== null;
            if (element) {
                appendRow(parts, new Part(id, 0, false));
            } else if (kind.same(kindRecord) && is<EndNeed>(fact)) {
                if (!grows) {
                    appendRow(parts, new Part(id, null, false));
                }
                for (let i: uint32 = 0; i < program.types.argumentCount(subject); i += 1) {
                    if (program.types.fieldAccess(subject, i).owned()) {
                        appendRow(parts, new Part(fact, i, false));
                    }
                }
            } else if (!grows && !kind.same(kindNominal)) {
                appendRow(parts, new Part(id, null, false));
            }
        }
        return new Supply(0, move(parts));
    }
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
            program.types.carrier(open) === null) ||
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
// Only storage that cannot be expressed in the declared binders needs a slot.
function nativeArgument(program: Program, open: TypeId): boolean {
    if (!program.types.open(open)) {
        return false;
    }
    const shape = program.types.at(open).shape;
    if (is<Variable>(shape)) {
        return shape.asked;
    }
    const kind = program.types.kind(open);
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

class NativeFields {
    private readonly positions: PairIndex;
    private readonly types: PairIndex;
    private readonly widths: Uint32Vector;
    private readonly declarations: PairIndex;

    constructor(program: Program, source: Definitions, types: IdList<TypeRow>, selection: Selection) {
        let positions = new PairIndex();
        let declared = new PairIndex();
        let storage = new PairIndex();
        let widths = zeros(program.types.count());
        let declarations = new PairIndex();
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
            const shape = program.types.at(type).shape;
            if (is<ClassType>(shape) && layout.form.external === null) {
                declarations.insert(shape.declaration.position, 0, type.position);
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
        this.declarations = move(declarations);
    }

    width(type: TypeId): uint32 {
        return this.widths.at(type.position);
    }

    declaration(shape: ClassType): TypeId | null {
        const row = this.declarations.lookup(shape.declaration.position, 0);
        return row === null ? null : new Id<TypeRow>(row);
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
function variation(
    program: Program,
    ends: EndPlan,
    source: Definitions,
    requirements: Requirements,
    written: WrittenDefinitions,
): Variation {
    const groups = requirements.groups();
    let positions = new Variation();
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        if (!ends.selection.facts.index.body(i)) {
            continue;
        }
        const id = new Id<InstanceKey>(i);
        const first = groups.instance(id);
        const terms = routineSubject(program, ends.selection, id);
        const body = written.body(id);
        const current = ends.selection.body(i, new Host());
        for (let j: uint32 = 0; j < terms.count; j += 1) {
            if (terms.alias(program, j) === null) {
                positions.varying.insert(first.position, j, 1);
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
            const receiver: uint32 =
                hook === null || native || !ends.ends(type) ? 0 : groups.instance(hook).position + 1;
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

// The declaration supplies the positions. Only explicit ends constrain their representation.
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
        const count = arity(program, source, owner);
        for (let j: uint32 = 0; j < count; j += 1) {
            const field = argument(program, source, owner, type, j);
            if (ends.operation(field) !== 0) {
                result.insert(owner.position, j, 1);
            }
        }
    }
    return move(result);
}

// A machine end consumes the stored record. Its own operation can fail even
// when no individual type parameter is the type of that record.
function recordEnds(program: Program, requirements: Requirements, ends: EndPlan): PairIndex {
    const needs = requirements.declared();
    const rows = requirements.supplied();
    let operations = zeros(needs.count());
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const row = rowAt(rows, i);
        const index = row.need.position;
        if (index >= needs.count() || row.excluded !== null || program.types.open(row.term)) {
            continue;
        }
        const need = needs.at(row.need);
        if (!is<EndNeed>(need.fact) || !program.types.kind(need.subject).same(kindRecord)) {
            continue;
        }
        const operation = ends.operation(row.term);
        if (operation !== 0) {
            const prior = operations.at(index);
            const fails = operation === 2 || operation === 4 || prior === 2 || prior === 4;
            const effect: uint32 = fails ? 2 : 1;
            operations.replace(index, prior > 2 || operation > 2 ? effect + 2 : effect);
        }
    }
    let result = new PairIndex();
    for (let i: uint32 = 0; i < needs.count(); i += 1) {
        if (operations.at(i) !== 0) {
            const need = needs.at(new Id<Need>(i));
            result.insert(need.own.position, need.subject.position, operations.at(i));
        }
    }
    return move(result);
}

export class BindingEnd implements ImplicitlyCopyable {
    readonly needed: boolean;
    readonly native: boolean;
    readonly fails: boolean;
    readonly executor: boolean;
    constructor(needed: boolean, native: boolean, fails: boolean, executor: boolean) {
        this.needed = needed;
        this.native = native;
        this.fails = fails;
        this.executor = executor;
    }
}

export class Families {
    readonly ends: borrow<EndPlan, ends>;
    readonly bounds: Bounds;
    readonly source: borrow<Definitions, rules>;
    readonly requirements: borrow<Requirements, requirements>;
    readonly written: borrow<WrittenDefinitions, rules>;
    private readonly program: borrow<Program, program>;
    private readonly routinesBySlot: Variation;
    private readonly nativeFields: NativeFields;

    private readonly receivers: Uint32Vector;
    private readonly layoutsBySlot: Variation;
    private readonly recordSlots: PairIndex;
    private readonly recordOperations: PairIndex;

    groups(): borrow<Groups, this> {
        return this.requirements.groups();
    }

    constructor(program: Program, ends: mut<EndPlan>, rules: NativeRequirements, requirements: Requirements) {
        const source: borrow<Definitions> = rules.source;
        const types: borrow<IdList<TypeRow>> = rules.types;
        const groups = requirements.groups();
        const positions = variation(program, ends, source, requirements, rules.written);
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
                if (!ends.nativeEnd(type) || arity(program, source, type) === 0) {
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
        this.written = rules.written;
        this.nativeFields = new NativeFields(program, source, types, ends.selection);
        this.recordSlots = recordPositions(program, ends, source, groups, types);
        this.recordOperations = recordEnds(program, requirements, ends);
        this.receivers = releaseOwners(program, ends, groups, types);
        this.layoutsBySlot = layoutVariation(program, ends, source, this.receivers, types);
        this.bounds = new Bounds(program, ends, rules, requirements, positions);
        this.routinesBySlot = move(positions);
        this.ends = ends;
    }

    bindingStorage(body: SelectedBody, ref: BindingRef): TypeId {
        const type = body.binding(ref).type;
        if (!this.program.types.at(type).open) {
            return type;
        }
        const local = this.written.binding(body.id, ref);
        return local === null ? type : this.ends.selection.body(body.number, body.domain).binding(local).type;
    }

    private mixedBinding(body: SelectedBody, ref: BindingRef): boolean {
        const id = body.id;
        return (
            is<Id<InstanceKey>>(id) &&
            this.routinesBySlot.places.lookup(this.groups().instance(id).position, ref.position) !== null
        );
    }

    bindingEnd(body: SelectedBody, ref: BindingRef): BindingEnd {
        const type = this.bindingStorage(body, ref);
        const physical = this.ends.ends(type);
        const mixed = this.mixedBinding(body, ref);
        const native = !mixed && this.ends.nativeEnd(type);
        if (!this.program.types.at(body.binding(ref).type).open) {
            return new BindingEnd(physical, native, this.ends.releasing.throws(type), this.ends.caller(type));
        }
        const effects = this.written.at(body.id).end(ref);
        return new BindingEnd(
            physical || (effects.needed && mixed),
            native,
            effects.fails,
            effects.executor && this.ends.selection.facts.driver.executor !== null,
        );
    }

    elementOperation(body: SelectedBody, type: TypeId): uint32 {
        if (!this.program.types.open(type)) {
            if (!this.ends.ends(type) || this.ends.drops(this.program, type)) {
                return 0;
            }
            const policy: uint32 = this.ends.releasing.throws(type) ? 2 : 1;
            return this.ends.caller(type) ? policy + 2 : policy;
        }
        const id = body.id;
        const parent = is<Id<InstanceKey>>(id) ? id : this.program.closure(id).owner;
        const group = this.groups().instance(parent);
        const position = this.binder(this.program, parent, type);
        if (position === null) {
            const declaration = this.written.at(id).own;
            return declaration === null ? 0 : (this.recordOperations.lookup(declaration.position, type.position) ?? 0);
        }
        if (this.bounds.requiredEnd(group, position, 4) !== null) {
            return 4;
        }
        if (this.bounds.requiredEnd(group, position, 2) !== null) {
            return 2;
        }
        if (this.bounds.requiredEnd(group, position, 3) !== null) {
            return 3;
        }
        return this.bounds.requiredEnd(group, position, 1) !== null ? 1 : 0;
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
            const native = this.recordSlots.lookup(layout, position) === null;
            if (native || this.ends.operation(this.argument(program, owner, owner, position)) !== 0) {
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
            if (this.stored(program, type, i) || program.types.staticDomain(program.types.argument(type, i)) !== null) {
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

    // Only a field as written can prove this read. Neither the first
    // application nor a missing row in the closed copy table is a proof.
    declaredCopy(id: InstanceId, type: TypeId): boolean {
        const program: borrow<Program> = this.program;
        if (!program.types.open(type)) {
            return this.ends.bitwise(type);
        }
        const shape = program.types.at(type).shape;
        if (is<Variable>(shape)) {
            const slot = this.binder(program, id, type);
            if (slot === null) {
                return false;
            }
            const head = this.groups().instance(id);
            const bound = this.bounds.copyBound(head, slot);
            return (bound !== null && bound === "Copy") || this.bounds.wordBound(head, slot) !== null;
        }
        const payload = optionalPayload(program, type);
        if (payload !== null || program.types.kind(type).same(kindArray)) {
            return this.declaredCopy(id, payload ?? program.types.argument(type, 0));
        }
        if (!is<ClassType>(shape)) {
            return false;
        }
        const owner = this.nativeFields.declaration(shape);
        if (owner === null) {
            return false;
        }
        const fields = this.source.fields(shape.declaration);
        for (let i: uint32 = 0; i < rowCount(fields); i += 1) {
            const field = rowAt(fields, i);
            if (field.content.read()) {
                continue;
            }
            if (!field.content.owned()) {
                return false;
            }
            const written = field.type;
            const position = classSubject(program, owner).position(program, written);
            if (position !== null) {
                if (!this.declaredCopy(id, program.types.argument(type, position))) {
                    return false;
                }
            } else if (program.types.open(written) || !this.ends.bitwise(written)) {
                return false;
            }
        }
        return true;
    }

    bitwise(type: TypeId): boolean {
        return this.ends.bitwise(type);
    }
    varying(id: InstanceId, position: uint32): boolean {
        return this.routinesBySlot.varying.lookup(this.groups().instance(id).position, position) !== null;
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
