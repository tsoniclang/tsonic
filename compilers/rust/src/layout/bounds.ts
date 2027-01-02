import { receiverFamily, WitnessReceiver } from "./questions.js";
import { carrierWord } from "@types/rows/carrier";
import type { WrittenDefinitions } from "@program/targets/needs/supply";
import { IdList } from "@base/identity/list";
import { endLinks, endPolicies, endSubject, type EndPlan, type Variation } from "./ends.js";
import { ScalarSet } from "@types/builtins/open-numbers";
import { Atomic, FetchAdd, MachineTarget } from "@core/operations/machine";
import { kindNominal, kindString, kindRecord, kindArray, kindList, kindUnion } from "@types/domains/domains";
import { arity, argument, storageRole, ReadHeads } from "./union.js";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { type InstanceId, type InstanceKey, OverloadKey, RequirementKey } from "@core/storage/key";
import { Error, is, move, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, rowAt, rowCount, type List } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Target } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/publication/select";
import type { Definitions } from "@program/targets/definitions";
import type { Groups } from "@program/targets/needs/groups";
import type { Requirements } from "@program/targets/needs/carry";
import { Members, type MemberForms } from "@program/targets/needs/members";
import type { Range } from "@program/targets/needs/range";
import {
    Shape,
    Call,
    Copy,
    Constant,
    Choice,
    Operate,
    End,
    overloadSubject,
    type Need,
    type NeedId,
    type Parameter,
    type Subject,
    type Fact,
} from "@program/targets/needs/need";
import { classSubject, routineSubject } from "@program/targets/parameters/subject";
import { ClassType, InterfaceType, Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";

export class Term implements ImplicitlyCopyable {
    readonly slot: uint32 | null;
    readonly type: TypeId;
    readonly first: uint32;
    readonly count: uint32;
    readonly varies: boolean;
    constructor(slot: uint32 | null, type: TypeId, first: uint32, count: uint32, varies: boolean) {
        this.first = first;
        this.count = count;
        this.varies = varies;
        this.slot = slot;
        this.type = type;
    }
}

export class Witness implements ImplicitlyCopyable {
    readonly need: NeedId;
    readonly requirement: RequirementKey | OverloadKey;
    readonly target: InstanceId;
    readonly receiver: TypeId;
    readonly family: uint32 | null;
    readonly first: uint32;
    constructor(
        need: NeedId,
        requirement: RequirementKey | OverloadKey,
        target: InstanceId,
        source: WitnessReceiver,
        first: uint32,
    ) {
        this.need = need;
        this.requirement = requirement;
        this.target = target;
        this.receiver = source.type;
        this.family = source.family;
        this.first = first;
    }

    parameters(program: Program): uint32 {
        const key = this.requirement;
        return is<OverloadKey>(key) ? key.actuals.count - 1 : contract(program, key).actuals.count;
    }
}

export class NativeRequirements {
    readonly written: borrow<WrittenDefinitions, written>;
    readonly types: borrow<IdList<TypeRow>, types>;
    readonly source: borrow<Definitions, source>;

    readonly mixed: Parameter;
    readonly fieldReads: borrow<ReadHeads, fieldReads>;
    constructor(
        source: Definitions,
        types: IdList<TypeRow>,
        written: WrittenDefinitions,
        mixed: Parameter,
        fieldReads: ReadHeads,
    ) {
        this.mixed = mixed;
        this.fieldReads = fieldReads;
        this.written = written;
        this.types = types;
        this.source = source;
    }
}

export class ScalarBound implements ImplicitlyCopyable {
    readonly routine: InstanceId;
    readonly left: Term;
    readonly right: Term | null;
    readonly operation: Operate | null;

    constructor(routine: InstanceId, left: Term, right: Term | null, operation: Operate | null) {
        this.routine = routine;
        this.left = left;
        this.right = right;
        this.operation = operation;
    }
}

export class Bound implements ImplicitlyCopyable {
    readonly routine: InstanceId;
    readonly subject: Term;
    readonly witness: uint32;
    readonly first: uint32;
    readonly position: uint32;
    constructor(routine: InstanceId, subject: Term, witness: uint32, first: uint32, position: uint32) {
        this.routine = routine;
        this.position = position;
        this.subject = subject;
        this.witness = witness;
        this.first = first;
    }
}

// Only a difference in substitution can turn a native operation at
// the representative into an explicit end for another family member.
class Choices {
    readonly program: borrow<Program, program>;
    readonly requirements: borrow<Requirements, requirements>;
    readonly groups: borrow<Groups, requirements>;
    readonly rules: borrow<NativeRequirements, rules>;
    readonly positions: borrow<Variation, positions>;

    readonly selected: borrow<Selection, selected>;

    constructor(
        program: Program,
        requirements: Requirements,
        rules: NativeRequirements,
        positions: Variation,
        selected: Selection,
    ) {
        this.selected = selected;
        this.program = program;
        this.requirements = requirements;
        this.groups = requirements.groups();
        this.rules = rules;
        this.positions = positions;
    }

    slot(id: InstanceId, type: TypeId): uint32 | null {
        const slot = routineSubject(this.program, this.selected, id).position(this.program, type);
        return slot !== null && this.positions.varying.lookup(this.groups.instance(id).position, slot) !== null
            ? slot
            : null;
    }

    closed(id: InstanceId, position: uint32): TypeId {
        return routineSubject(this.program, this.selected, id).actual(this.program, position);
    }

    // The shared solver has already substituted the caller’s arguments. Select the
    // corresponding child, including arguments that occur twice in the same type.
    child(parent: Subject, type: TypeId): Subject {
        return is<Id<TypeRow>>(parent) ? type : this.requirements.terms().find(this.program, type, parent);
    }

    project(terms: mut<List<Term>>, id: InstanceId | null, subject: Subject): Term {
        const type = this.requirements.terms().term(subject);
        if (!this.program.types.open(type)) {
            return leaf(null, type);
        }
        if (is<Variable>(this.program.types.at(type).shape)) {
            const slot = id === null ? null : this.slot(id, type);
            if (slot === null || id === null) {
                throw new Error("Rust predicate has an unbound argument");
            }
            return leaf(slot, this.closed(id, slot));
        }
        let children = createList<Term>();
        let images = new IdList<TypeRow>();
        const count = arity(this.program, this.rules.source, type);
        for (let i: uint32 = 0; i < count; i += 1) {
            const part = argument(this.program, this.rules.source, type, type, i);
            const child = this.child(subject, part);
            const value = this.project(terms, id, child);
            appendRow(children, value);
            images.append(value.type);
        }
        // Rebuild the physical head from this substitution, including nested
        // constructors. The written arguments stay in their original slots.
        const image = is<ClassType>(this.program.types.at(type).shape)
            ? this.program.types.existing(type, null, images)
            : this.groups.type(type);
        return application(terms, image ?? type, children);
    }

    arguments(
        terms: mut<List<Term>>,
        id: InstanceId | null,
        subject: Subject,
        key: RequirementKey | OverloadKey,
    ): Term {
        const type = this.requirements.terms().term(subject);
        let values = createList<Term>();
        if (is<OverloadKey>(key)) {
            for (let j: uint32 = 1; j < key.actuals.count; j += 1) {
                const part = overloadSubject(this.program, key, type, j);
                appendRow(values, this.project(terms, id, this.child(subject, part)));
            }
            return application(terms, type, values);
        }
        const shape = this.program.types.at(type).shape;
        if (!is<InterfaceType>(shape)) {
            throw new Error("Missing Rust predicate contract");
        }
        for (let j: uint32 = 0; j < shape.actuals.count; j += 1) {
            const part = this.program.types.argument(shape.actuals, j);
            appendRow(values, this.project(terms, id, this.child(subject, part)));
        }
        return application(terms, type, values);
    }
}

function leaf(slot: uint32 | null, type: TypeId): Term {
    return new Term(slot, type, 0, 0, slot !== null);
}

function application(terms: mut<List<Term>>, type: TypeId, children: List<Term>): Term {
    const start = rowCount(terms);
    let varies = false;
    for (let i: uint32 = 0; i < rowCount(children); i += 1) {
        const child = rowAt(children, i);
        varies = varies || child.varies;
        appendRow(terms, child);
    }
    return new Term(null, type, start, rowCount(children), varies);
}

function equalTerms(terms: List<Term>, left: Term, right: Term): boolean {
    const a = left.slot;
    const b = right.slot;
    if (a !== null || b !== null) {
        return a !== null && b !== null && a === b;
    }
    if (!left.type.same(right.type) || left.count !== right.count) {
        return false;
    }
    for (let i: uint32 = 0; i < left.count; i += 1) {
        if (!equalTerms(terms, rowAt(terms, left.first + i), rowAt(terms, right.first + i))) {
            return false;
        }
    }
    return true;
}

function contract(program: Program, key: RequirementKey): InterfaceType {
    const shape = program.types.at(key.contract).shape;
    if (!is<InterfaceType>(shape)) {
        throw new Error("Expected a selected Rust contract");
    }
    return shape;
}

// A source member or lexical overload is carried by a static trait.
class TraitForms implements MemberForms {
    asks(need: Need, _range: Range): boolean {
        const fact: borrow<Fact> = need.fact;
        return is<Call>(fact) && is<RequirementKey | OverloadKey>(fact.open);
    }

    bounded(_need: Need, _range: Range): boolean {
        return true;
    }
}

function providers(view: Choices, witnesses: mut<List<Witness>>, terms: mut<List<Term>>): PairIndex {
    const members = new Members(view.program, view.requirements, new TraitForms());
    const supplied = view.requirements.supplied();
    let first = zeros(members.count());
    for (let i: uint32 = 0; i < members.count(); i += 1) {
        const member = members.at(i);
        const fact: borrow<Fact> = view.requirements.need(member.need).fact;
        const key = is<Call>(fact) ? fact.open : null;
        if (!is<RequirementKey | OverloadKey>(key)) {
            throw new Error("Missing selected trait member");
        }
        const answers = members.answers(i);
        for (let j: uint32 = 0; j < rowCount(answers); j += 1) {
            const row = rowAt(supplied, rowAt(answers, j));
            const target = row.answer;
            const contract = row.contract;
            if (contract === null || !is<Id<InstanceKey>>(target)) {
                continue;
            }
            const start = view.arguments(terms, null, contract, key).first;
            const family = is<RequirementKey>(key)
                ? receiverFamily(
                      view.program,
                      row.term,
                      target,
                      view.requirements.terms().term(contract),
                      members.providers(i),
                  )
                : null;
            if (first.at(i) === 0) {
                first.replace(i, rowCount(witnesses) + 1);
            }
            appendRow(witnesses, new Witness(member.need, key, target, new WitnessReceiver(row.term, family), start));
        }
    }
    let names = new PairIndex();
    const needs = view.requirements.declared();
    for (let i: uint32 = 0; i < needs.count(); i += 1) {
        const number = members.number(new Id<Need>(i));
        if (number !== null && first.at(number) !== 0) {
            names.insert(i, 0, first.at(number) - 1);
        }
    }
    return move(names);
}

function collect(
    view: Choices,
    terms: mut<List<Term>>,
    clauses: mut<List<Bound>>,
    scalars: mut<List<ScalarBound>>,
    names: PairIndex,
): void {
    for (let i: uint32 = 0; i < view.program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        if (!view.selected.facts.index.body(i) || !view.groups.instance(id).same(id)) {
            continue;
        }
        const definition = view.rules.written.at(id);
        for (let j: uint32 = 0; j < definition.requirements.count(); j += 1) {
            const requirement = view.requirements.at(definition.requirements.at(j));
            const fact: borrow<Fact> = view.requirements.need(requirement.need).fact;
            const contract = requirement.contract;
            if (is<Operate>(fact)) {
                const subject = view.project(terms, id, requirement.subject);
                const other = contract === null ? null : view.project(terms, id, contract);
                if (subject.varies || (other !== null && other.varies)) {
                    if (fact.destinationFirst) {
                        if (other === null) {
                            throw new Error("Conversion missing its input");
                        }
                        appendRow(scalars, new ScalarBound(id, other, subject, fact));
                    } else {
                        appendRow(scalars, new ScalarBound(id, subject, other, fact));
                    }
                }
                continue;
            }
            if (is<Constant>(fact) && !fact.identity) {
                const type = view.requirements.terms().term(requirement.subject);
                if (view.program.types.scalars(type) !== null) {
                    const subject = view.project(terms, id, requirement.subject);
                    if (subject.varies) {
                        appendRow(scalars, new ScalarBound(id, subject, null, null));
                    }
                }
                continue;
            }
            if (!is<Call>(fact) || !is<RequirementKey | OverloadKey>(fact.open) || contract === null) {
                continue;
            }
            const witness = names.lookup(requirement.need.position, 0);
            if (witness === null) {
                throw new Error("No implementation supplied for Rust member requirement");
            }
            const subject = view.project(terms, id, requirement.subject);
            const args = view.arguments(terms, id, contract, fact.open);
            if (subject.varies || args.varies) {
                appendRow(clauses, new Bound(id, subject, witness, args.first, j));
            }
        }
    }
}

// A declaration can be used through different subsets of its methods. Keep
// methods together exactly when every implementation can provide every one.
function applications(program: Program, witnesses: List<Witness>, terms: List<Term>): Uint32Vector {
    let result = zeros(rowCount(witnesses));
    for (let i: uint32 = 0; i < rowCount(witnesses); i += 1) {
        const left = rowAt(witnesses, i);
        const key = left.requirement;
        const receiver = left.family;
        let first = i;
        for (let j: uint32 = 0; j < i; j += 1) {
            const right = rowAt(witnesses, j);
            const candidate = right.family;
            if (
                receiver === null
                    ? candidate !== null || !left.receiver.same(right.receiver)
                    : candidate === null || candidate !== receiver
            ) {
                continue;
            }
            const other = right.requirement;
            if (is<OverloadKey>(key)) {
                if (!left.need.same(right.need)) {
                    continue;
                }
            } else if (
                is<OverloadKey>(other) ||
                !contract(program, key).declaration.same(contract(program, other).declaration)
            ) {
                continue;
            }
            let equal = true;
            const count = left.parameters(program);
            for (let n: uint32 = 0; n < count; n += 1) {
                if (!equalTerms(terms, rowAt(terms, left.first + n), rowAt(terms, right.first + n))) {
                    equal = false;
                    break;
                }
            }
            if (equal) {
                if (is<OverloadKey>(key) && !left.target.same(right.target)) {
                    throw new Error("Incoherent scalar overload for a checked selector tuple");
                }
                first = j;
                break;
            }
        }
        result.replace(i, first);
    }
    return move(result);
}

function contracts(witnesses: List<Witness>, implementations: Uint32Vector): Uint32Vector {
    let coverage = new PairIndex();
    let methods = new PairIndex();
    let groups = zeros(rowCount(witnesses));
    for (let i: uint32 = 0; i < rowCount(witnesses); i += 1) {
        const member = rowAt(witnesses, i).need.position;
        coverage.insert(member, implementations.at(i), 1);
    }
    for (let i: uint32 = 0; i < rowCount(witnesses); i += 1) {
        const member = rowAt(witnesses, i).need.position;
        const prior = methods.insert(member, 0, i);
        if (prior !== null) {
            const first = groups.at(prior);
            groups.replace(i, first);
            continue;
        }
        let first = i;
        for (let j: uint32 = 0; j < i; j += 1) {
            if (groups.at(j) !== j) {
                continue;
            }
            const other = rowAt(witnesses, j).need.position;
            let equal = true;
            for (let k: uint32 = 0; k < rowCount(witnesses); k += 1) {
                if (
                    implementations.at(k) === k &&
                    (coverage.lookup(member, k) === null) !== (coverage.lookup(other, k) === null)
                ) {
                    equal = false;
                    break;
                }
            }
            if (equal) {
                first = j;
                break;
            }
        }
        groups.replace(i, first);
    }
    return move(groups);
}

function include(
    clauses: mut<List<Bound>>,
    bound: Bound,
    groups: Uint32Vector,
    terms: List<Term>,
    count: uint32,
): uint32 {
    for (let i: uint32 = 0; i < rowCount(clauses); i += 1) {
        const prior = rowAt(clauses, i);
        if (
            !prior.routine.same(bound.routine) ||
            !equalTerms(terms, prior.subject, bound.subject) ||
            groups.at(prior.witness) !== groups.at(bound.witness)
        ) {
            continue;
        }
        let equal = true;
        for (let j: uint32 = 0; j < count; j += 1) {
            const a = rowAt(terms, prior.first + j);
            const b = rowAt(terms, bound.first + j);
            if (!equalTerms(terms, a, b)) {
                equal = false;
                break;
            }
        }
        if (equal) {
            return i;
        }
    }
    const index = rowCount(clauses);
    appendRow(clauses, bound);
    return index;
}

// A shape contributes its representation, an operation its own capability.
// The subject is already in the binders of the receiving definition.
function wordElement(view: Choices, subject: Subject): TypeId | null {
    const terms = view.requirements.terms();
    const term = terms.term(subject);
    const carrier = view.program.types.carrier(term);
    if (carrier === null || !carrier.kind.same(carrierWord)) {
        return null;
    }
    return terms.term(view.child(subject, carrier.element));
}

function cellDemand(view: Choices): PairIndex {
    let required = new PairIndex();
    for (let i: uint32 = 0; i < view.rules.types.count(); i += 1) {
        const type = view.rules.types.at(i);
        const shape = view.program.types.at(type).shape;
        if (!is<ClassType>(shape) || shape.actuals.count === 0 || !view.groups.type(type).same(type)) {
            continue;
        }
        const head = view.requirements.of(shape.declaration);
        for (let j: uint32 = 0; j < head.count(); j += 1) {
            const row = view.requirements.at(head.at(j));
            if (!is<Shape>(view.requirements.need(row.need).fact)) {
                continue;
            }
            const element = wordElement(view, row.subject);
            if (element !== null) {
                const slot = classSubject(view.program, type).position(view.program, element);
                if (slot !== null) {
                    required.insert(type.position, slot, 1);
                }
            }
        }
    }
    return move(required);
}

function wordDemand(view: Choices): PairIndex {
    let required = new PairIndex();
    for (let i: uint32 = 0; i < view.program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        if (!view.selected.facts.index.body(i) || !view.groups.instance(id).same(id)) {
            continue;
        }
        const definition = view.rules.written.at(id);
        for (let j: uint32 = 0; j < definition.requirements.count(); j += 1) {
            const row = view.requirements.at(definition.requirements.at(j));
            const fact: borrow<Fact> = view.requirements.need(row.need).fact;
            let add = false;
            if (is<Call>(fact)) {
                const target: borrow<Target> = fact.target;
                if (!is<MachineTarget>(target) || !is<Atomic>(target.operation)) {
                    continue;
                }
                add = is<FetchAdd>(target.operation.action);
            } else if (!is<Shape>(fact)) {
                continue;
            }
            const element = wordElement(view, row.subject);
            if (element !== null) {
                const slot = view.slot(id, element);
                if (slot !== null) {
                    const operation: uint32 = add ? 1 : 0;
                    required.insert(i, slot * 2 + operation, 1);
                }
            }
        }
    }
    return move(required);
}

// A physical end is selected only for a published End. The outer
// container consumes its owned positions, never its loans.
function demand(view: Choices, required: mut<PairIndex>, id: InstanceId, subject: Subject): void {
    const open = view.requirements.terms().term(subject);
    if (!view.program.types.open(open)) {
        return;
    }
    const slot = view.slot(id, open);
    if (slot !== null) {
        required.insert(id.position, slot, open.position);
        return;
    }
    const kind = view.program.types.kind(open);
    if (kind.same(kindUnion)) {
        for (let i: uint32 = 0; i < view.program.types.memberCount(open); i += 1) {
            demand(view, required, id, view.child(subject, view.program.types.member(open, i)));
        }
        return;
    }
    const record = kind.same(kindRecord);
    if (!record && !kind.same(kindList) && !kind.same(kindArray)) {
        return;
    }
    for (let i: uint32 = 0; i < view.program.types.argumentCount(open); i += 1) {
        if (!record || view.program.types.fieldAccess(open, i).owned()) {
            demand(view, required, id, view.child(subject, view.program.types.argument(open, i)));
        }
    }
}

// A T which happens to have only been called with i32 is still a T.
// Rust Copy implies Clone. Use the weaker bound unless the declared
// domain itself admits only scalar values that copy bit for bit.
function copyDemand(view: Choices): PairIndex {
    let required = new PairIndex();
    for (let i: uint32 = 0; i < view.program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        if (!view.selected.facts.index.body(i) || !view.groups.instance(id).same(id)) {
            continue;
        }
        const definition = view.rules.written.at(id);
        for (let j: uint32 = 0; j < definition.requirements.count(); j += 1) {
            const row = view.requirements.at(definition.requirements.at(j));
            const fact: borrow<Fact> = view.requirements.need(row.need).fact;
            if ((is<Copy>(fact) && !row.fieldOnly) || is<Operate>(fact)) {
                demand(view, required, id, row.subject);
            }
        }
    }
    return move(required);
}

function releaseDemand(view: Choices, ends: EndPlan, origins: mut<PairIndex>): PairIndex {
    let required = new PairIndex();
    let selected = new PairIndex();
    for (let i: uint32 = 0; i < view.program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        if (!view.selected.facts.index.body(i) || !view.groups.instance(id).same(id)) {
            continue;
        }
        const definition = view.rules.written.at(id);
        for (let j: uint32 = 0; j < definition.requirements.count(); j += 1) {
            const row = view.requirements.at(definition.requirements.at(j));
            if (!row.fieldOnly && is<End>(view.requirements.need(row.need).fact)) {
                const slot = view.slot(id, view.requirements.terms().term(row.subject));
                if (slot !== null) {
                    origins.insert(i, slot, row.need.position);
                }
                demand(view, required, id, row.subject);
            }
        }
        const members = view.groups.members(id);
        const width = routineSubject(view.program, view.selected, id).count;
        for (let position: uint32 = 0; position < width; position += 1) {
            if (required.lookup(i, position) === null) {
                continue;
            }
            const ordered = view.positions.ordered(view.program, ends, id, position);
            let total: TypeId | null = null;
            let withExecutor: TypeId | null = null;
            const base = position * 4;
            for (let j: uint32 = 0; j < rowCount(members); j += 1) {
                const member = rowAt(members, j);
                if (!is<Id<InstanceKey>>(member)) {
                    throw new Error("An arrow cannot supply a routine parameter");
                }
                const value = view.closed(member, position);
                const operation: uint32 = ordered && ends.nativeEnd(value) ? 1 : ends.operation(value);
                if (operation === 1) {
                    total = value;
                } else if (operation === 3) {
                    withExecutor = value;
                } else if (operation !== 0) {
                    selected.insert(i, base + operation, value.position);
                }
            }
            // One fallible invocation also handles total suppliers. Asking for
            // the converse would lose the failure or reject a valid owner.
            if (total !== null && selected.lookup(i, base + 2) === null) {
                selected.insert(i, base + 1, total.position);
            }
            if (withExecutor !== null && selected.lookup(i, base + 4) === null) {
                selected.insert(i, base + 3, withExecutor.position);
            }
        }
    }
    return move(selected);
}

// End traits live on the argument's type, not on the type using it.
// Supply only the operations that a retained routine actually requires.
function endSuppliers(
    view: Choices,
    ends: EndPlan,
    required: PairIndex,
    foreign: mut<PairIndex>,
    demands: mut<PairIndex>,
): PairIndex {
    let result = new PairIndex();
    for (let i: uint32 = 0; i < view.program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        if (!ends.selection.facts.index.body(i)) {
            continue;
        }
        const first = view.groups.instance(id);
        const app = view.program.instance(id).application;
        const owner = app.owner;
        const width: uint32 = owner === null ? 0 : arity(view.program, view.rules.source, owner);
        for (let j: uint32 = 0; j < width + app.actuals.count; j += 1) {
            if (view.positions.varying.lookup(first.position, j) === null) {
                continue;
            }
            const subject = view.closed(id, j);
            const type = endSubject(view.program, subject);
            if (ends.releasing.has(type) && !ends.ends(type)) {
                continue;
            }
            const actual: uint32 = ends.nativeEnd(type) ? 1 : ends.operation(type);
            for (let wanted: uint32 = 1; wanted <= 2; wanted += 1) {
                const key = j * 4 + wanted;
                if (required.lookup(first.position, key) === null) {
                    continue;
                }
                demands.insert(i, key, type.position);
                if (actual >= wanted) {
                    continue;
                }
                const layout = view.program.classLayout(type);
                if (layout !== null && layout.form.external !== null && actual === 0) {
                    foreign.insert(type.position, wanted, 1);
                    continue;
                }
                result.insert(type.position, wanted, 1);
                if (!ends.consumingEnd(type)) {
                    result.insert(view.groups.type(type).position, wanted + 2, 1);
                }
            }
        }
    }
    for (let i: uint32 = 0; i < view.program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (ends.consumingEnd(type)) {
            result.insert(view.groups.type(type).position, 0, 1);
        }
    }
    return move(result);
}

function readDemand(view: Choices, copies: PairIndex, words: PairIndex, owners: mut<PairIndex>): ReadHeads {
    let reads = new ReadHeads(view.rules.mixed);
    for (let i: uint32 = 0; i < view.program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        if (!view.selected.facts.index.body(i)) {
            continue;
        }
        const first = view.groups.instance(id);
        const subject = routineSubject(view.program, view.selected, id);
        if (subject.count === 0) {
            continue;
        }
        if (id.same(first)) {
            const body = view.rules.written.body(id);
            for (let j: uint32 = 0; j < rowCount(body.signature.parameters); j += 1) {
                const row = body.binding(rowAt(body.signature.parameters, j));
                const slot = view.slot(id, row.type);
                if (slot === null || !row.mode.read()) {
                    continue;
                }
                if (words.lookup(i, slot * 2) !== null || words.lookup(i, slot * 2 + 1) !== null) {
                    continue;
                }
                const receiver = subject.owner;
                const inherited = receiver !== null && slot < subject.offset;
                const readOnly =
                    receiver !== null && view.rules.fieldReads.unsized(view.groups.type(receiver).position, slot);
                const owned =
                    (inherited && !readOnly) ||
                    copies.lookup(i, slot) !== null ||
                    (!inherited && storageRole(view.program, body, row.type));
                reads.record(view.program, i, slot, row.type, owned);
            }
        }
    }
    // Enumerate implementations only after every definition has its answer.
    for (let i: uint32 = 0; i < view.program.instances(); i += 1) {
        if (!view.selected.facts.index.body(i)) {
            continue;
        }
        const id = new Id<InstanceKey>(i);
        const first = view.groups.instance(id);
        const subject = routineSubject(view.program, view.selected, id);
        for (let j: uint32 = 0; j < subject.count; j += 1) {
            if (reads.projects(first.position, j)) {
                owners.insert(view.program.types.representation(subject.actual(view.program, j)).position, 0, 1);
            }
        }
    }
    return move(reads);
}

function evaluationTerms(view: Choices, terms: mut<List<Term>>, operands: mut<PairIndex>): PairIndex {
    let starts = new PairIndex();
    for (let i: uint32 = 0; i < view.program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        if (!view.selected.facts.index.body(i) || !view.groups.instance(id).same(id)) {
            continue;
        }
        const definition = view.rules.written.at(id);
        const own = definition.own;
        if (own === null) {
            continue;
        }
        for (let j: uint32 = 0; j < definition.requirements.count(); j += 1) {
            const row = view.requirements.at(definition.requirements.at(j));
            const fact: borrow<Fact> = view.requirements.need(row.need).fact;
            const type = view.requirements.terms().term(row.subject);
            if (
                (is<Constant>(fact) && fact.identity) ||
                (is<Choice>(fact) && fact.disposal) ||
                (is<End>(fact) && !row.fieldOnly && view.program.types.kind(type).same(kindRecord))
            ) {
                const value = view.project(terms, id, row.subject);
                operands.insert(i, j, rowCount(terms));
                appendRow(terms, value);
            }
        }
        for (let j: uint32 = 0; j < view.requirements.evaluationCount(own); j += 1) {
            const tuple = view.requirements.evaluationAt(own, j);
            let parts = createList<Term>();
            for (let k: uint32 = 0; k < rowCount(tuple.arguments); k += 1) {
                appendRow(parts, view.project(terms, id, rowAt(tuple.arguments, k)));
            }
            starts.insert(i, j, rowCount(terms));
            for (let k: uint32 = 0; k < rowCount(parts); k += 1) {
                appendRow(terms, rowAt(parts, k));
            }
        }
    }
    return move(starts);
}

export class Bounds {
    readonly operands: PairIndex;
    readonly evaluations: PairIndex;
    private readonly reads: ReadHeads;
    readonly readOwners: PairIndex;
    private readonly byNeed: PairIndex;
    readonly witnesses: List<Witness>;
    readonly foreign: PairIndex;
    readonly nativeRoutes: PairIndex;
    readonly links: PairIndex;
    private readonly policies: PairIndex;
    readonly arguments: List<Term>;
    readonly clauses: List<Bound>;
    readonly memberClauses: PairIndex;
    readonly called: PairIndex;
    readonly scalars: List<ScalarBound>;
    private readonly groups: Uint32Vector;
    private readonly implementations: Uint32Vector;
    private readonly cells: PairIndex;
    private readonly words: PairIndex;
    private readonly copies: PairIndex;
    private readonly releases: PairIndex;
    private readonly suppliers: PairIndex;
    constructor(
        program: Program,
        ends: EndPlan,
        rules: NativeRequirements,
        requirements: Requirements,
        positions: Variation,
    ) {
        const groups = requirements.groups();
        const view = new Choices(program, requirements, rules, positions, ends.selection);
        let witnesses = createList<Witness>();
        let terms = createList<Term>();
        let direct = createList<Bound>();
        let scalars = createList<ScalarBound>();
        const operations = providers(view, witnesses, terms);
        collect(view, terms, direct, scalars, operations);
        let operands = new PairIndex();
        this.evaluations = evaluationTerms(view, terms, operands);
        this.operands = move(operands);
        this.byNeed = move(operations);
        this.scalars = move(scalars);
        this.cells = cellDemand(view);
        const words = wordDemand(view);
        const copies = copyDemand(view);
        let modes = new PairIndex();
        const text = ScalarSet.member(kindString);
        for (let i: uint32 = 0; i < copies.count(); i += 1) {
            const id = new Id<InstanceKey>(copies.leftAt(i));
            const position = copies.rightAt(i);
            const formal = new Id<TypeRow>(copies.valueAt(i));
            const choices = program.types.scalars(formal);
            const bitwise = choices !== null && text !== null && !choices.contains(text);
            modes.insert(id.position, position, bitwise ? 1 : 2);
        }
        let owners = new PairIndex();
        this.reads = readDemand(view, modes, words, owners);
        this.words = move(words);
        for (let i: uint32 = 0; i < rules.types.count(); i += 1) {
            const owner = rules.types.at(i);
            if (program.types.kind(owner).same(kindNominal) && program.types.applied(owner)) {
                const head = groups.type(owner).position;
                for (let j: uint32 = 0; j < program.types.argumentCount(owner); j += 1) {
                    if (rules.fieldReads.projects(head, j)) {
                        owners.insert(program.types.representation(program.types.argument(owner, j)).position, 0, 1);
                    }
                }
            }
        }
        this.readOwners = move(owners);
        this.copies = move(modes);
        let origins = new PairIndex();
        const releases = releaseDemand(view, ends, origins);
        let foreign = new PairIndex();
        let demands = new PairIndex();
        this.suppliers = endSuppliers(view, ends, releases, foreign, demands);
        const links = endLinks(program, rules.source, groups, rules.types, foreign);
        const policies = endPolicies(groups, demands, foreign, origins);
        let nativeRoutes = new PairIndex();
        for (let i: uint32 = 0; i < demands.count(); i += 1) {
            const first = groups.instance(new Id<InstanceKey>(demands.leftAt(i)));
            const key = demands.rightAt(i);
            const type = demands.valueAt(i);
            const operation = key % 4;
            if (policies.lookup(first.position, key) !== null && foreign.lookup(type, operation) === null) {
                nativeRoutes.insert(type, operation, 1);
            }
        }
        this.nativeRoutes = move(nativeRoutes);
        this.links = move(links);
        this.foreign = move(foreign);
        this.policies = move(policies);
        this.releases = move(releases);

        const implementations = applications(program, witnesses, terms);
        const sets = contracts(witnesses, implementations);
        let clauses = createList<Bound>();
        let members = new PairIndex();
        let called = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(direct); i += 1) {
            const bound = rowAt(direct, i);
            const key = bound.witness;
            const count = rowAt(witnesses, key).parameters(program);
            const clause = include(clauses, bound, sets, terms, count);
            members.insert(bound.routine.position, bound.position, clause);
            called.insert(clause, rowAt(witnesses, key).need.position, 1);
        }
        this.groups = move(sets);
        this.implementations = move(implementations);
        this.witnesses = move(witnesses);
        this.arguments = move(terms);
        this.clauses = move(clauses);
        this.memberClauses = move(members);
        this.called = move(called);
    }
    suppliesEnd(type: TypeId, owner: TypeId, fails: boolean): boolean {
        const offset: uint32 = this.plainLayout(owner) ? 2 : 0;
        const operation: uint32 = fails ? 2 : 1;
        return this.suppliers.lookup(type.position, offset + operation) !== null;
    }

    plainLayout(owner: TypeId): boolean {
        return this.suppliers.lookup(owner.position, 0) === null;
    }

    routed(id: InstanceId, position: uint32, operation: uint32): boolean {
        return this.policies.lookup(id.position, position * 4 + operation) !== null;
    }

    cellBound(owner: TypeId, position: uint32): string | null {
        return this.cells.lookup(owner.position, position) === null ? null : "tsonic_runtime::atomic::Scalar";
    }

    wordBound(id: InstanceId, position: uint32): string | null {
        if (this.words.lookup(id.position, position * 2 + 1) !== null) {
            return "tsonic_runtime::atomic::FetchAdd";
        }
        return this.words.lookup(id.position, position * 2) === null ? null : "tsonic_runtime::atomic::Scalar";
    }

    unsized(id: InstanceId, position: uint32): boolean {
        return this.reads.unsized(id.position, position);
    }

    projectsRead(id: InstanceId, position: uint32): boolean {
        return this.reads.projects(id.position, position);
    }

    addsRead(id: InstanceId, position: uint32): boolean {
        return this.reads.extra(id.position, position) !== null;
    }

    copyBound(id: InstanceId, position: uint32): string | null {
        const mode = this.copies.lookup(id.position, position);
        return mode === null ? null : mode === 1 ? "Copy" : "Clone";
    }

    requiredEnd(id: InstanceId, position: uint32, operation: uint32): TypeId | null {
        const actual = this.releases.lookup(id.position, position * 4 + operation);
        return actual === null ? null : new Id<TypeRow>(actual);
    }

    sameSubject(left: uint32, right: uint32): boolean {
        const a = rowAt(this.clauses, left);
        const b = rowAt(this.clauses, right);
        return a.routine.same(b.routine) && equalTerms(this.arguments, a.subject, b.subject);
    }
    operation(need: NeedId): uint32 {
        const witness = this.byNeed.lookup(need.position, 0);
        if (witness === null) {
            throw new Error("Missing selected trait for lexical operation");
        }
        return this.group(witness);
    }

    group(index: uint32): uint32 {
        return this.groups.at(index);
    }
    same(left: uint32, right: uint32): boolean {
        return this.implementations.at(left) === this.implementations.at(right);
    }
}
