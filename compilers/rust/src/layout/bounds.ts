import { Cleanup } from "@core/storage/layout";
import { bodyExecutor } from "./driver.js";
import { optionalPayload } from "@program/types/type-contents";
import { MachineTarget, Storage, storageEnd } from "@core/operations/machine";
import { BindingRef } from "@core/bodies/structure";
import { EndValue, EndRange, EndOffer } from "@program/targets/control/cleanup";
import type { IdList } from "@base/identity/list";
import { endLinks, endSubject, type EndPlan } from "./ends.js";
import { kindUnion, kindRecord, kindArray, kindList } from "@types/domains/domains";
import { arity, argument, readRecord } from "./union.js";
import { pointer } from "./loan.js";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { Needs, Dependence } from "@program/targets/parameters/dependence";
import { ValueUses } from "@program/targets/parameters/uses";
import { Call, Literal, Scalar, Cast, Negate, type ExpressionKind } from "@core/bodies/expressions";
import type { InstanceId, InstanceKey, RequirementKey } from "@core/storage/key";
import { Error, is, move, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, rowAt, rowCount, type List } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host, type Invocation, type Target } from "@program/targets/control/bodies";
import type { Use, Suspension } from "@program/targets/control/events";
import type { Selection } from "@program/targets/publication/select";
import type { Definitions, Representatives } from "@program/targets/definitions";
import { routineSubject } from "@program/targets/parameters/subject";
import { InterfaceType, Variable, readPassing, type TypeId, type TypeRow } from "@types/rows/type-rows";

// The selected closure is part of the method's code. Calling a closed
// implementation from a parameterized receiver loses that choice.
function hasSupplier(selected: Selection, id: InstanceId, source: Definitions): boolean {
    const body = selected.body(id.position, new Host());
    const sites = source.operations(id);
    for (let i: uint32 = 0; i < rowCount(sites.calls); i += 1) {
        const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(rowAt(sites.calls, i)).kind;
        if (is<Call<Use, Invocation>>(kind)) {
            for (let j: uint32 = 0; j < rowCount(kind.target.suppliers); j += 1) {
                const set = rowAt(kind.target.suppliers, j);
                if (set !== null && rowCount(set) !== 0) {
                    return true;
                }
            }
        }
    }
    return false;
}

function nativeNeeds(program: Program, selected: Selection, source: Definitions): Dependence {
    let needs = new Needs(program.instances());
    let heads = new PairIndex();
    let uses = new ValueUses();
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        if (!selected.facts.index.body(i)) {
            continue;
        }
        const id = new Id<InstanceKey>(i);
        const subject = routineSubject(program, selected, id);
        if (subject.count === 0) {
            continue;
        }
        const body = selected.body(i, new Host());
        const earlier = heads.insert(program.instance(id).origin.node.position, 0, i);
        if (earlier !== null) {
            const first = new Id<InstanceKey>(earlier);
            if (
                !source.groups.routine(id).same(source.groups.routine(first)) &&
                (hasSupplier(selected, id, source) || hasSupplier(selected, first, source))
            ) {
                const original = routineSubject(program, selected, first);
                for (let j: uint32 = 0; j < subject.count; j += 1) {
                    if (!original.actual(program, j).same(subject.actual(program, j))) {
                        needs.mark(earlier, j);
                        needs.mark(i, j);
                    }
                }
            }
        }
        const result = source.result(id);
        const returned = body.signature.result.type;
        const record = optionalPayload(program, returned) ?? returned;
        if (result !== null && readRecord(program, source, record)) {
            const open = optionalPayload(program, result) ?? result;
            if (program.types.kind(open).same(kindRecord)) {
                for (let field: uint32 = 0; field < program.types.argumentCount(record); field += 1) {
                    const closed = program.types.argument(record, field);
                    if (pointer(program, closed, readPassing) || program.types.kind(closed).same(kindUnion)) {
                        continue;
                    }
                    const slot = subject.position(program, program.types.argument(open, field));
                    if (slot !== null) {
                        needs.mark(i, slot);
                    }
                }
            }
        }
        uses.collect(body);
        for (let j: uint32 = 0; j < body.expressionCount(); j += 1) {
            const ref = body.expressionRef(j);
            const row = body.expression(ref);
            if (!row.reachable || !program.types.storageKind(row.type).numeric()) {
                continue;
            }
            const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
            if (
                uses.formed.lookup(i, j) === null &&
                !is<Literal>(kind) &&
                !is<Scalar<Use>>(kind) &&
                !is<Negate<Use>>(kind) &&
                !is<Cast<Use>>(kind)
            ) {
                continue;
            }
            const open = source.expression(id, ref);
            const slot = open === null ? null : subject.position(program, open);
            if (slot !== null) {
                needs.mark(i, slot);
            }
        }
    }
    return new Dependence(program, selected, source, move(needs));
}

export function nativeConvention(
    program: Program,
    selected: Selection,
    needs: Dependence,
    keys: mut<PairIndex>,
    id: InstanceId,
): uint32 {
    if (needs.none(program, id)) {
        return 0;
    }
    const subject = routineSubject(program, selected, id);
    let key: uint32 = 0;
    for (let i: uint32 = 0; i < subject.count; i += 1) {
        if (!needs.at(id, i)) {
            continue;
        }
        const label = keys.count() + 1;
        const row = keys.insert(key, i, label) ?? label;
        const index = keys.count() + 1;
        key = keys.insert(row, subject.actual(program, i).position, index) ?? index;
    }
    return key;
}

export function staticCall(program: Program, requirement: RequirementKey): boolean {
    const owner = program.types.at(requirement.owner).shape;
    const head = program.types.at(requirement.contract).shape;
    if (!is<Variable>(owner) || owner.asked || !is<InterfaceType>(head) || requirement.actuals.count !== 0) {
        return false;
    }
    for (let i: uint32 = 0; i < head.actuals.count; i += 1) {
        const arg = program.types.argument(head.actuals, i);
        const shape = program.types.at(arg).shape;
        if (!is<Variable>(shape) || shape.asked) {
            return false;
        }
        for (let j: uint32 = 0; j < i; j += 1) {
            if (arg.same(program.types.argument(head.actuals, j))) {
                return false;
            }
        }
    }
    return true;
}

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
    readonly requirement: RequirementKey;
    readonly target: InstanceId;
    readonly receiver: TypeId;
    readonly first: uint32;
    constructor(requirement: RequirementKey, target: InstanceId, receiver: TypeId, first: uint32) {
        this.requirement = requirement;
        this.target = target;
        this.receiver = receiver;
        this.first = first;
    }
}

export class NativeRequirements {
    readonly types: borrow<IdList<TypeRow>, types>;
    readonly source: borrow<Definitions, source>;
    readonly needs: Dependence;
    constructor(program: Program, selected: Selection, source: Definitions, types: IdList<TypeRow>) {
        this.types = types;
        this.source = source;
        this.needs = nativeNeeds(program, selected, source);
    }
}

export class SelectedFunction implements ImplicitlyCopyable {
    readonly group: uint32;
    readonly target: InstanceId;
    readonly receiver: TypeId;
    constructor(group: uint32, target: InstanceId, receiver: TypeId) {
        this.group = group;
        this.target = target;
        this.receiver = receiver;
    }
}

export class Bound implements ImplicitlyCopyable {
    readonly routine: InstanceId;
    readonly subject: Term;
    readonly witness: uint32 | SelectedFunction;
    readonly first: uint32;
    constructor(routine: InstanceId, subject: Term, witness: uint32 | SelectedFunction, first: uint32) {
        this.routine = routine;
        this.subject = subject;
        this.witness = witness;
        this.first = first;
    }
}

class Forwarding implements ImplicitlyCopyable {
    readonly caller: InstanceId;
    readonly target: InstanceId;
    readonly open: InstanceKey;
    constructor(caller: InstanceId, target: InstanceId, open: InstanceKey) {
        this.caller = caller;
        this.target = target;
        this.open = open;
    }
}

// Only a difference in substitution can turn a native operation at
// the representative into an explicit end for another family member.
function mixedEnd(ends: EndPlan, a: TypeId, b: TypeId): boolean {
    return !a.same(b) && (ends.operation(a) !== 0 || ends.operation(b) !== 0);
}

// A family can contain a native drop and an infallible release. Its
// parameter then needs the release operation whichever member came first.
export class Variation {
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

    // A single element may have an ordinary Rust destructor even when its
    // container must explicitly visit every live member in reverse order.
    ordered(program: Program, ends: EndPlan, id: InstanceId, position: uint32): boolean {
        if (this.explicit.lookup(id.position, position) !== null) {
            return true;
        }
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
            const element = program.types.argument(open, 0);
            const slot = routineSubject(program, ends.selection, id).position(program, element);
            if (slot !== null && slot === position) {
                return true;
            }
        }
        return false;
    }
}

class Choices {
    readonly program: borrow<Program, program>;
    readonly groups: borrow<Representatives, groups>;
    readonly rules: borrow<NativeRequirements, rules>;
    readonly positions: borrow<Variation, positions>;

    readonly selected: borrow<Selection, selected>;

    constructor(
        program: Program,
        groups: Representatives,
        rules: NativeRequirements,
        positions: Variation,
        selected: Selection,
    ) {
        this.selected = selected;
        this.program = program;
        this.groups = groups;
        this.rules = rules;
        this.positions = positions;
    }

    slot(id: InstanceId, type: TypeId): uint32 | null {
        const slot = routineSubject(this.program, this.selected, id).position(this.program, type);
        return slot !== null && this.positions.varying.lookup(this.groups.routine(id).position, slot) !== null
            ? slot
            : null;
    }

    actual(id: InstanceId, arg: TypeId): Term {
        const position = routineSubject(this.program, this.selected, id).position(this.program, arg);
        if (position === null) {
            throw new Error("Expected a selected Rust contract parameter");
        }
        return leaf(this.slot(id, arg), this.closed(id, position));
    }

    closed(id: InstanceId, position: uint32): TypeId {
        return routineSubject(this.program, this.selected, id).actual(this.program, position);
    }

    // Both images are supplied by the selected call. The closed image
    // identifies the layout, the open one tells which positions vary.
    image(terms: mut<List<Term>>, id: InstanceId, open: TypeId, closed: TypeId): Term {
        if (!this.program.types.at(open).open || is<Variable>(this.program.types.at(open).shape)) {
            return leaf(this.slot(id, open), closed);
        }
        const count = arity(this.program, this.rules.source, closed);
        let children = createList<Term>();
        for (let i: uint32 = 0; i < count; i += 1) {
            const origin = argument(this.program, this.rules.source, closed, open, i);
            const value = argument(this.program, this.rules.source, closed, closed, i);
            appendRow(children, this.image(terms, id, origin, value));
        }
        return application(terms, closed, children);
    }

    forwardedType(edge: Forwarding, slot: uint32): TypeId {
        const owner = this.program.instance(edge.target).application.owner;
        const image = edge.open.owner;
        const count: uint32 = owner === null ? 0 : arity(this.program, this.rules.source, owner);
        const open =
            owner !== null && image !== null && slot < count
                ? argument(this.program, this.rules.source, owner, image, slot)
                : this.program.types.argument(edge.open.actuals, slot - count);
        return open;
    }

    forwarded(terms: mut<List<Term>>, edge: Forwarding, old: Term): Term {
        if (!old.varies) {
            return old;
        }
        const slot = old.slot;
        if (slot !== null) {
            const open = this.forwardedType(edge, slot);
            return this.image(terms, edge.caller, open, this.closed(edge.target, slot));
        }
        let children = createList<Term>();
        for (let i: uint32 = 0; i < old.count; i += 1) {
            const child: Term = rowAt(terms, old.first + i);
            appendRow(children, this.forwarded(terms, edge, child));
        }
        return application(terms, old.type, children);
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

// Keep selected witnesses even in non-representative applications. Each supplies
// a different concrete implementation of the same open operation.
function choiceConvention(view: Choices, id: InstanceId): uint32 {
    const body = view.selected.facts.bodies.instance(id);
    const fails = view.groups.written(view.selected, id).signature.fails;
    const effect: uint32 = fails ? 1 : 0;
    return bodyExecutor(view.selected, body) ? effect + 2 : effect;
}

function choose(
    view: Choices,
    chosen: mut<List<SelectedFunction>>,
    target: InstanceId,
    first: InstanceId,
): SelectedFunction {
    const mode = choiceConvention(view, target);
    let group = rowCount(chosen);
    for (let i: uint32 = 0; i < rowCount(chosen); i += 1) {
        const prior = rowAt(chosen, i);
        if (target.same(prior.target)) {
            return prior;
        }
        if (view.rules.needs.first(prior.target).same(first) && choiceConvention(view, prior.target) === mode) {
            group = prior.group;
        }
    }
    const result = new SelectedFunction(group, target, view.closed(target, 0));
    appendRow(chosen, result);
    return result;
}

function collect(
    view: Choices,
    chosen: mut<List<SelectedFunction>>,
    witnesses: mut<List<Witness>>,
    terms: mut<List<Term>>,
    clauses: mut<List<Bound>>,
): List<Forwarding> {
    const selection: borrow<Selection> = view.selected;
    let edges = createList<Forwarding>();
    for (let i: uint32 = 0; i < view.program.instances(); i += 1) {
        if (!selection.facts.index.body(i)) {
            continue;
        }
        const id = new Id<InstanceKey>(i);
        const first = view.groups.routine(id);
        const app = view.program.instance(id).application;
        const owner = app.owner;
        const width: uint32 = owner === null ? 0 : arity(view.program, view.rules.source, owner);
        const count = app.actuals.count + width;
        let generic = false;
        for (let j: uint32 = 0; j < count; j += 1) {
            if (view.positions.varying.lookup(first.position, j) !== null) {
                generic = true;
                break;
            }
        }
        if (!generic) {
            continue;
        }
        const body = selection.body(id.position, new Host());
        for (let j: uint32 = 0; j < body.expressionCount(); j += 1) {
            const ref = body.expressionRef(j);
            const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(ref).kind;
            if (!is<Call<Use, Invocation>>(kind)) {
                continue;
            }
            const target: borrow<Target> = kind.target.target;
            if (!is<Id<InstanceKey>>(target)) {
                continue;
            }
            const key = view.rules.source.requirement(id, ref);
            if (key === null) {
                const open = view.rules.source.call(id, ref);
                if (open === null) {
                    continue;
                }
                const declaration = view.rules.needs.first(target);
                if (view.rules.needs.asked(declaration)) {
                    const actual = view.program.types.argument(open.actuals, 0);
                    const slot = view.slot(id, actual);
                    if (slot !== null) {
                        const item = choose(view, chosen, target, declaration);
                        if (id.same(first)) {
                            appendRow(clauses, new Bound(id, leaf(slot, item.receiver), item, 0));
                        }
                        continue;
                    }
                }
                if (id.same(first)) {
                    appendRow(edges, new Forwarding(id, target, open));
                }
                continue;
            }
            const slot = view.slot(id, key.owner);
            const receiver = view.program.instance(target).application.owner;
            if (slot === null || receiver === null) {
                continue;
            }
            const head = contract(view.program, key);
            const start = rowCount(terms);
            for (let k: uint32 = 0; k < head.actuals.count; k += 1) {
                const type = view.program.types.argument(head.actuals, k);
                appendRow(terms, view.actual(id, type));
            }
            if (id.same(first)) {
                appendRow(clauses, new Bound(id, leaf(slot, receiver), rowCount(witnesses), start));
            }
            appendRow(witnesses, new Witness(key, target, receiver, start));
        }
    }
    return move(edges);
}

// A declaration can be used through different subsets of its methods. Keep
// methods together exactly when every implementation can provide every one.
function applications(program: Program, witnesses: List<Witness>, terms: List<Term>): Uint32Vector {
    let result = zeros(rowCount(witnesses));
    for (let i: uint32 = 0; i < rowCount(witnesses); i += 1) {
        const left = rowAt(witnesses, i);
        const head = contract(program, left.requirement);
        let first = i;
        for (let j: uint32 = 0; j < i; j += 1) {
            const right = rowAt(witnesses, j);
            if (
                !left.receiver.same(right.receiver) ||
                !head.declaration.same(contract(program, right.requirement).declaration)
            ) {
                continue;
            }
            let equal = true;
            for (let n: uint32 = 0; n < head.actuals.count; n += 1) {
                if (!rowAt(terms, left.first + n).type.same(rowAt(terms, right.first + n).type)) {
                    equal = false;
                    break;
                }
            }
            if (equal) {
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
        const member = rowAt(witnesses, i).requirement.member.position;
        coverage.insert(member, implementations.at(i), 1);
    }
    for (let i: uint32 = 0; i < rowCount(witnesses); i += 1) {
        const member = rowAt(witnesses, i).requirement.member.position;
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
            const other = rowAt(witnesses, j).requirement.member.position;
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

function sameWitness(groups: Uint32Vector, a: uint32 | SelectedFunction, b: uint32 | SelectedFunction): boolean {
    if (is<SelectedFunction>(a)) {
        return is<SelectedFunction>(b) && a.group === b.group;
    }
    return !is<SelectedFunction>(b) && groups.at(a) === groups.at(b);
}

function include(
    clauses: mut<List<Bound>>,
    bound: Bound,
    groups: Uint32Vector,
    terms: List<Term>,
    count: uint32,
): void {
    for (let i: uint32 = 0; i < rowCount(clauses); i += 1) {
        const prior = rowAt(clauses, i);
        if (
            !prior.routine.same(bound.routine) ||
            !equalTerms(terms, prior.subject, bound.subject) ||
            !sameWitness(groups, prior.witness, bound.witness)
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
            return;
        }
    }
    appendRow(clauses, bound);
}

// A selected argument can mention several of the caller's parameters. Only
// the free positions of this routine can become its Rust obligations.
function demand(view: Choices, required: mut<PairIndex>, id: InstanceId, open: TypeId): void {
    if (!view.program.types.open(open)) {
        return;
    }
    const position = view.slot(id, open);
    if (position !== null) {
        required.insert(view.groups.routine(id).position, position, 1);
        return;
    }
    if (view.program.types.kind(open).same(kindUnion)) {
        for (let i: uint32 = 0; i < view.program.types.memberCount(open); i += 1) {
            demand(view, required, id, view.program.types.member(open, i));
        }
        return;
    }
    const record = view.program.types.kind(open).same(kindRecord);
    if (!record && !view.program.types.applied(open)) {
        return;
    }
    for (let i: uint32 = 0; i < view.program.types.argumentCount(open); i += 1) {
        if (!record || view.program.types.fieldAccess(open, i).owned()) {
            demand(view, required, id, view.program.types.argument(open, i));
        }
    }
}

function releaseDemand(view: Choices, ends: EndPlan, edges: List<Forwarding>): PairIndex {
    let selected = new PairIndex();
    let required = new PairIndex();
    for (let i: uint32 = 0; i < view.program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        if (!ends.selection.facts.index.body(i) || !view.groups.routine(id).same(id)) {
            continue;
        }
        const app = view.program.instance(id).application;
        const owner = app.owner;
        if (app.actuals.count === 0 && (owner === null || arity(view.program, view.rules.source, owner) === 0)) {
            continue;
        }
        const body = ends.selection.body(i, new Host());
        const sites = view.rules.source.operations(id);
        for (let j: uint32 = 0; j < rowCount(sites.calls); j += 1) {
            const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(
                rowAt(sites.calls, j),
            ).kind;
            if (!is<Call<Use, Invocation>>(call)) {
                continue;
            }
            const target: borrow<Target> = call.target.target;
            if (
                !is<MachineTarget>(target) ||
                !is<Storage>(target.operation) ||
                !storageEnd.same(target.operation.action)
            ) {
                continue;
            }
            const open = view.rules.source.expression(id, rowAt(call.inputs, 0).expression);
            if (open !== null) {
                demand(view, required, id, open);
            }
        }
        for (let j: uint32 = 0; j < rowCount(sites.ends); j += 1) {
            const end = rowAt(sites.ends, j);
            const root = is<EndValue>(end)
                ? end.value.root
                : is<EndRange>(end)
                  ? end.source
                  : is<EndOffer>(end)
                    ? end.value
                    : end.binding;
            if (!is<BindingRef>(root)) {
                continue;
            }
            const row = body.binding(root);
            const open = view.rules.source.binding(id, root);
            if (open !== null && (is<EndValue>(end) || (row.mode.owned() && ends.ends(row.type)))) {
                demand(view, required, id, open);
            }
        }
    }
    let before: uint32 = 0;
    let direct: uint32 = 0;
    while (before !== required.count() + selected.count()) {
        before = required.count() + selected.count();
        while (direct < required.count()) {
            const routine = new Id<InstanceKey>(required.leftAt(direct));
            const position = required.rightAt(direct);
            const value = view.closed(routine, position);
            const ordered = ends.nativeEnd(value) && view.positions.ordered(view.program, ends, routine, position);
            const operation: uint32 = ordered ? 1 : ends.operation(value);
            if (operation !== 0) {
                selected.insert(routine.position, position * 4 + operation, value.position);
            }
            direct += 1;
        }
        for (let i: uint32 = 0; i < rowCount(edges); i += 1) {
            const edge = rowAt(edges, i);
            const callee = view.groups.routine(edge.target);
            const owner = view.program.instance(edge.target).application.owner;
            const width: uint32 = owner === null ? 0 : arity(view.program, view.rules.source, owner);
            const count: uint32 = edge.open.actuals.count + width;
            for (let j: uint32 = 0; j < count; j += 1) {
                if (required.lookup(callee.position, j) === null) {
                    continue;
                }
                const open = view.forwardedType(edge, j);
                demand(view, required, edge.caller, open);
                const slot = view.slot(edge.caller, open);
                if (slot === null) {
                    continue;
                }
                // The witnesses with the most demanding ends may differ on the two sides of a call.
                for (let end: uint32 = 1; end <= 4; end += 1) {
                    const value = selected.lookup(callee.position, j * 4 + end);
                    if (value !== null) {
                        selected.insert(edge.caller.position, slot * 4 + end, value);
                    }
                }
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
        const first = view.groups.routine(id);
        if (!ends.selection.facts.index.body(i)) {
            continue;
        }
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
                demands.insert(i, key, subject.position);
                if (actual >= wanted) {
                    continue;
                }
                const layout = view.program.classLayout(type);
                if (layout !== null && layout.form.external !== null && actual === 0) {
                    foreign.insert(subject.position, wanted, 1);
                    continue;
                }
                result.insert(type.position, wanted, 1);
                if (!ends.consumingEnd(type)) {
                    result.insert(view.groups.layout(type).position, wanted + 2, 1);
                }
            }
        }
    }
    for (let i: uint32 = 0; i < view.program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (ends.consumingEnd(type)) {
            result.insert(view.groups.layout(type).position, 0, 1);
        }
    }
    return move(result);
}

// A selected hook can itself require a foreign operation. Its caller
// quantifies the witness independently, just like a direct forwarding call.
function propagatePolicies(
    view: Choices,
    releases: PairIndex,
    edges: List<Forwarding>,
    policies: mut<PairIndex>,
): void {
    let prior: uint32 = 0;
    while (prior !== policies.count()) {
        prior = policies.count();
        for (let i: uint32 = 0; i < releases.count(); i += 1) {
            const caller = releases.leftAt(i);
            const key = releases.rightAt(i);
            const subject = releases.lookup(caller, key);
            if (subject === null || policies.lookup(caller, key) !== null) {
                continue;
            }
            const cleanup = view.program.cleanup(new Id<TypeRow>(subject));
            const hook = is<Cleanup>(cleanup) ? cleanup.hook : null;
            if (hook !== null && policies.lookup(view.groups.routine(hook).position, 0) !== null) {
                policies.insert(caller, key, 1);
                policies.insert(caller, 0, 1);
            }
        }
        for (let i: uint32 = 0; i < rowCount(edges); i += 1) {
            const edge = rowAt(edges, i);
            const target = view.groups.routine(edge.target).position;
            if (policies.lookup(target, 0) === null) {
                continue;
            }
            const width = routineSubject(view.program, view.selected, edge.target).count;
            for (let j: uint32 = 0; j < width; j += 1) {
                for (let operation: uint32 = 1; operation <= 2; operation += 1) {
                    if (policies.lookup(target, j * 4 + operation) === null) {
                        continue;
                    }
                    const slot = view.slot(edge.caller, view.forwardedType(edge, j));
                    if (slot !== null) {
                        policies.insert(edge.caller.position, slot * 4 + operation, 1);
                        policies.insert(edge.caller.position, 0, 1);
                    }
                }
            }
        }
    }
}

export class Bounds {
    readonly witnesses: List<Witness>;
    readonly chosen: List<SelectedFunction>;
    readonly foreign: PairIndex;
    readonly links: PairIndex;
    private readonly policies: PairIndex;
    readonly arguments: List<Term>;
    readonly clauses: List<Bound>;
    private readonly groups: Uint32Vector;
    private readonly implementations: Uint32Vector;
    private readonly releases: PairIndex;
    private readonly suppliers: PairIndex;
    constructor(
        program: Program,
        ends: EndPlan,
        rules: NativeRequirements,
        groups: Representatives,
        positions: Variation,
    ) {
        const view = new Choices(program, groups, rules, positions, ends.selection);
        let witnesses = createList<Witness>();
        let terms = createList<Term>();
        let direct = createList<Bound>();
        let chosen = createList<SelectedFunction>();
        const edges = collect(view, chosen, witnesses, terms, direct);
        this.chosen = move(chosen);
        const releases = releaseDemand(view, ends, edges);
        let foreign = new PairIndex();
        let demands = new PairIndex();
        this.suppliers = endSuppliers(view, ends, releases, foreign, demands);
        const links = endLinks(program, rules.source, groups, rules.types, foreign);
        let policies = new PairIndex();
        for (let i: uint32 = 0; i < demands.count(); i += 1) {
            const subject = new Id<TypeRow>(demands.valueAt(i));
            const key = demands.rightAt(i);
            if (
                foreign.lookup(subject.position, key % 4) !== null ||
                links.lookup(groups.layout(subject).position, 0) !== null
            ) {
                const first = groups.routine(new Id<InstanceKey>(demands.leftAt(i)));
                policies.insert(first.position, key, 1);
                policies.insert(first.position, 0, 1);
            }
        }
        this.links = move(links);
        propagatePolicies(view, releases, edges, policies);
        this.foreign = move(foreign);
        this.policies = move(policies);
        this.releases = move(releases);

        const implementations = applications(program, witnesses, terms);
        const sets = contracts(witnesses, implementations);
        let clauses = createList<Bound>();
        for (let i: uint32 = 0; i < rowCount(direct); i += 1) {
            const bound = rowAt(direct, i);
            const key = bound.witness;
            const count: uint32 = is<SelectedFunction>(key)
                ? 0
                : contract(program, rowAt(witnesses, key).requirement).actuals.count;
            include(clauses, bound, sets, terms, count);
        }
        // Every new clause is visited once, including clauses on recursive edges.
        for (let i: uint32 = 0; i < rowCount(clauses); i += 1) {
            const bound: Bound = rowAt(clauses, i);
            const key = bound.witness;
            for (let j: uint32 = 0; j < rowCount(edges); j += 1) {
                const edge = rowAt(edges, j);
                if (!groups.routine(edge.target).same(bound.routine)) {
                    continue;
                }
                const subject = view.forwarded(terms, edge, bound.subject);
                if (is<SelectedFunction>(key)) {
                    if (subject.varies) {
                        include(clauses, new Bound(edge.caller, subject, key, 0), sets, terms, 0);
                    }
                    continue;
                }
                const witness = rowAt(witnesses, key);
                const head = contract(program, witness.requirement);
                let args = createList<Term>();
                for (let k: uint32 = 0; k < head.actuals.count; k += 1) {
                    const old: Term = rowAt(terms, bound.first + k);
                    appendRow(args, view.forwarded(terms, edge, old));
                }
                const actuals = application(terms, witness.requirement.contract, args);
                if (subject.varies || actuals.varies) {
                    include(
                        clauses,
                        new Bound(edge.caller, subject, bound.witness, actuals.first),
                        sets,
                        terms,
                        actuals.count,
                    );
                }
            }
        }
        this.groups = move(sets);
        this.implementations = move(implementations);
        this.witnesses = move(witnesses);
        this.arguments = move(terms);
        this.clauses = move(clauses);
    }
    choice(target: InstanceId): SelectedFunction | null {
        for (let i: uint32 = 0; i < rowCount(this.chosen); i += 1) {
            const item = rowAt(this.chosen, i);
            if (item.target.same(target)) {
                return item;
            }
        }
        return null;
    }

    suppliesEnd(type: TypeId, owner: TypeId, fails: boolean): boolean {
        const offset: uint32 = this.plainLayout(owner) ? 2 : 0;
        const operation: uint32 = fails ? 2 : 1;
        return this.suppliers.lookup(type.position, offset + operation) !== null;
    }

    plainLayout(owner: TypeId): boolean {
        return this.suppliers.lookup(owner.position, 0) === null;
    }

    witnessed(id: InstanceId, position: uint32, operation: uint32): boolean {
        return this.policies.lookup(id.position, position * 4 + operation) !== null;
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
    group(index: uint32): uint32 {
        return this.groups.at(index);
    }
    same(left: uint32, right: uint32): boolean {
        return this.implementations.at(left) === this.implementations.at(right);
    }
}
