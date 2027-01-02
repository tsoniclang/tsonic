import { Disposals } from "./questions.js";
import type { ReadHeads } from "./union.js";
import { carrierWord } from "@types/rows/carrier";
import { Atomic, MachineTarget } from "@core/operations/machine";
import { classSubject, routineSubject } from "@program/targets/parameters/subject";
import { Bounds, NativeRequirements } from "./bounds.js";
import { Constructors } from "./constructors.js";
import { Joins } from "./joins.js";
import { type EndPlan, Variation } from "./ends.js";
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
    Parameter,
    Call,
    FieldSite,
    Native,
    Shape,
    Copy,
    Constant,
    Choice,
    End as EndNeed,
} from "@program/targets/needs/need";
import { arity, argument, callbackRead, includesSlot, readRecord } from "./union.js";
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
import type { Definitions } from "@program/targets/definitions";
import {
    kindArray,
    kindUnsafeCell,
    kindBlock,
    kindBoolean,
    kindChar,
    kindCallable,
    kindRecord,
    kindInterface,
    kindList,
    kindNominal,
} from "@types/domains/domains";
import { Application, ClassType, StaticCalculation, Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";

// An isolated read is native. A second type may be needed only at the combined head.
export class NativeForms implements Language {
    private readonly program: borrow<Program, program>;
    private readonly names: Rules;
    readonly mixed: Parameter;

    constructor(program: Program) {
        this.program = program;
        let names = new Rules();
        this.mixed = new Parameter(names.add("Read and owner types"));
        this.names = move(names);
    }

    rules(): borrow<Rules, this> {
        return this.names;
    }

    answer(_need: Need, _range: Range): Answer {
        return new Native();
    }

    onClass(need: Need): boolean {
        if (is<Copy | EndNeed>(need.fact)) {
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
        } else if ((is<Constant>(fact) && fact.identity) || (is<Choice>(fact) && fact.disposal)) {
            if (!grows) {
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

// Only storage that cannot be expressed in the declared binders needs a slot.
function nativeArgument(program: Program, constructors: Constructors, open: TypeId): boolean | Variable {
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
        return nativeArgument(program, constructors, program.types.argument(open, 0));
    }
    const payload = optionalPayload(program, open);
    if (payload !== null) {
        return nativeArgument(program, constructors, payload);
    }
    if (is<Application>(shape)) {
        const head = program.types.at(shape.head).shape;
        if (is<Variable>(head) && constructors.field(program, head) !== null) {
            return head;
        }
        return true;
    }
    return false;
}

// A nominal field can itself carry opaque native storage. Pass that
// storage as one argument without expanding the field's own layout.
function carriesNative(program: Program, constructors: Constructors, open: TypeId, closed: TypeId): boolean {
    if (!program.types.open(open) || !program.types.kind(open).same(kindNominal)) {
        return false;
    }
    const layout = program.classLayout(closed);
    if (layout === null) {
        return false;
    }
    for (let i: uint32 = 0; i < layout.fields.count; i += 1) {
        const declared = program.field(program.at(layout.fields, i)).declared;
        if (declared !== null) {
            const storage = nativeArgument(program, constructors, declared);
            if (!is<Variable>(storage) && storage) {
                return true;
            }
        }
    }
    return false;
}

// A pointer field has one result convention even if a concrete function
// signature participates in more than one generic field.
function callbackFields(program: Program, rules: NativeRequirements, ends: EndPlan): PairIndex {
    let inputs = new PairIndex();
    for (let index: uint32 = 0; index < rules.types.count(); index += 1) {
        const type = rules.types.at(index);
        if (!program.types.kind(type).same(kindRecord)) {
            continue;
        }
        const family = rules.source.record(type);
        if (family === null) {
            continue;
        }
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            const open = program.types.argument(family.pattern, i);
            if (!program.types.kind(open).same(kindCallable)) {
                continue;
            }
            const signature = program.types.argument(type, i);
            if (ends.selection.facts.failures.value(open)) {
                inputs.insert(signature.position, 0, 1);
            }
            for (let j: uint32 = 0; j < program.types.parameterCount(open); j += 1) {
                const formal = program.types.parameterType(open, j);
                if (!is<Variable>(program.types.at(formal).shape) || !callbackRead(program, family.pattern, formal)) {
                    continue;
                }
                const kind = program.types.kind(program.types.parameterType(signature, j));
                if (kind.numeric() || kind.same(kindBoolean) || kind.same(kindChar)) {
                    inputs.insert(signature.position, j + 1, 1);
                }
            }
        }
    }
    return move(inputs);
}

class NativeFields {
    readonly callbackInputs: PairIndex;
    readonly projections: PairIndex;
    readonly reads: PairIndex;
    readonly owners: PairIndex;
    private readonly positions: PairIndex;
    private readonly types: PairIndex;
    private readonly widths: Uint32Vector;

    constructor(
        program: Program,
        rules: NativeRequirements,
        groups: Groups,
        constructors: Constructors,
        ends: EndPlan,
    ) {
        const types: borrow<IdList<TypeRow>> = rules.types;
        const source: borrow<Definitions> = rules.source;
        let positions = new PairIndex();
        let declared = new PairIndex();
        let storage = new PairIndex();
        let widths = zeros(program.types.count());
        let projections = new PairIndex();
        let reads = new PairIndex();
        let owners = new PairIndex();
        for (let i: uint32 = 0; i < types.count(); i += 1) {
            const type = types.at(i);
            if (readRecord(program, source, type)) {
                widths.replace(type.position, program.types.argumentCount(type));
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
            const head = groups.type(type).position;
            const count = width;
            for (let slot: uint32 = 0; slot < count; slot += 1) {
                if (rules.fieldReads.extra(head, slot) !== null) {
                    reads.insert(type.position, slot, width);
                    owners.insert(type.position, width, slot);
                    storage.insert(type.position, width, program.types.argument(type, slot).position);
                    width += 1;
                }
            }
            for (let j: uint32 = 0; j < layout.fields.count; j += 1) {
                const field = program.field(program.at(layout.fields, j));
                const open = field.declared;
                if (open === null) {
                    continue;
                }
                const representation = nativeArgument(program, constructors, open);
                if (is<Variable>(representation)) {
                    projections.insert(type.position, representation.position, 1);
                    continue;
                }
                if (!representation && !carriesNative(program, constructors, open, field.type)) {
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
        this.projections = move(projections);
        this.reads = move(reads);
        this.owners = move(owners);
        this.callbackInputs = callbackFields(program, rules, ends);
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
function variation(
    program: Program,
    ends: EndPlan,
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
        const terms = routineSubject(program, ends.selection, first);
        if (first.same(id)) {
            for (let j: uint32 = 0; j < terms.count; j += 1) {
                if (terms.alias(program, j) === null) {
                    positions.varying.insert(first.position, j, 1);
                }
            }
            continue;
        }
        const body = written.body(id);
        const current = ends.selection.body(i, new Host());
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
        const supplied = routineSubject(program, ends.selection, id);
        for (let j: uint32 = 0; j < terms.count; j += 1) {
            if (terms.alias(program, j) === null) {
                positions.compareEnds(ends, first.position, j, terms.actual(program, j), supplied.actual(program, j));
            }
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
            const next = argument(program, source, first, current, j);
            if (!original.same(next)) {
                slots.varying.insert(first.position, j, 1);
            }
            slots.compareEnds(ends, first.position, j, original, next);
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
// Index native heads when the implementation is selected. Only the head
// comes from a supplier. Arguments always come from the projected term.
function operandHeads(program: Program, requirements: Requirements, ends: EndPlan): PairIndex {
    const declared = requirements.declared();
    const rows = requirements.supplied();
    let result = new PairIndex();
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const row = rowAt(rows, i);
        const index = row.need.position;
        if (row.excluded !== null || index >= declared.count() || program.types.open(row.term)) {
            continue;
        }
        const fact: borrow<Fact> = declared.at(row.need).fact;
        if (is<EndNeed>(fact)) {
            if (ends.stepGroup(row.term) === null || !ends.consumingEnd(row.term)) {
                continue;
            }
        } else if (!(is<Constant>(fact) && fact.identity) && !(is<Choice>(fact) && fact.disposal)) {
            continue;
        }
        result.insert(index, 0, row.term.position);
    }
    return move(result);
}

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
    readonly joins: Joins;
    readonly constructors: Constructors;
    readonly ends: borrow<EndPlan, ends>;
    readonly bounds: Bounds;
    readonly disposals: Disposals;
    readonly source: borrow<Definitions, rules>;
    readonly requirements: borrow<Requirements, requirements>;
    readonly fieldReads: borrow<ReadHeads, rules>;
    readonly written: borrow<WrittenDefinitions, rules>;
    private readonly program: borrow<Program, program>;
    private readonly routinesBySlot: Variation;
    private readonly nativeFields: NativeFields;

    private readonly receivers: Uint32Vector;
    private readonly layoutsBySlot: Variation;
    private readonly recordSlots: PairIndex;
    private readonly recordOperations: PairIndex;
    private readonly heads: PairIndex;

    groups(): borrow<Groups, this> {
        return this.requirements.groups();
    }

    constructor(program: Program, ends: mut<EndPlan>, rules: NativeRequirements, requirements: Requirements) {
        const source: borrow<Definitions> = rules.source;
        const types: borrow<IdList<TypeRow>> = rules.types;
        const groups = requirements.groups();
        const positions = variation(program, ends, requirements, rules.written);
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
        this.joins = new Joins(program, ends.selection, rules.written, groups);
        this.constructors = new Constructors(program, ends.selection, types);
        this.fieldReads = rules.fieldReads;
        this.nativeFields = new NativeFields(program, rules, groups, this.constructors, ends);
        this.recordSlots = recordPositions(program, ends, source, groups, types);
        this.recordOperations = recordEnds(program, requirements, ends);
        this.heads = operandHeads(program, requirements, ends);
        this.receivers = releaseOwners(program, ends, groups, types);
        this.layoutsBySlot = layoutVariation(program, ends, source, this.receivers, types);
        this.disposals = new Disposals(program, requirements, ends);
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

    operandHead(index: uint32): TypeId | null {
        const type = this.heads.lookup(index, 0);
        return type === null ? null : new Id<TypeRow>(type);
    }

    recordOperation(id: NeedId): uint32 {
        const need = this.requirements.need(id);
        return this.recordOperations.lookup(need.own.position, need.subject.position) ?? 0;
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

    projects(owner: TypeId, position: uint32): boolean {
        return this.nativeFields.projections.lookup(owner.position, position) !== null;
    }

    callbackFails(signature: TypeId): boolean {
        return (
            this.nativeFields.callbackInputs.lookup(signature.position, 0) !== null ||
            this.ends.selection.facts.failures.value(signature)
        );
    }

    callbackScalar(signature: TypeId, position: uint32): boolean {
        return this.nativeFields.callbackInputs.lookup(signature.position, position + 1) !== null;
    }

    readSlot(owner: TypeId, position: uint32): uint32 | null {
        return this.nativeFields.reads.lookup(owner.position, position);
    }

    readOwner(owner: TypeId, position: uint32): uint32 | null {
        return this.nativeFields.owners.lookup(owner.position, position);
    }

    fieldSlot(type: TypeId, field: uint32): uint32 | null {
        return this.nativeFields.slot(type, field);
    }

    storageArgument(program: Program, type: TypeId, index: uint32): TypeId {
        const field = this.nativeFields.argument(type, index);
        return field === null ? this.argument(program, type, type, index) : field;
    }

    stored(program: Program, type: TypeId, position: uint32): boolean {
        return (
            position >= this.arity(program, type) ||
            this.projects(type, position) ||
            this.storage(program, type, position, false)
        );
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
        const owner = this.constructors.owner(shape);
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
