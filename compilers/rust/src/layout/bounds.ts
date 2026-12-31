import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { Call, type ExpressionKind } from "@core/bodies/expressions";
import type { InstanceId, InstanceKey, RequirementKey } from "@core/storage/key";
import { Error, is, move, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, rowAt, rowCount, type List } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host, type Invocation, type Target } from "@program/targets/control/bodies";
import type { Use, Suspension } from "@program/targets/control/events";
import type { Selection } from "@program/targets/control/select";
import type { Definitions, Representatives } from "@program/targets/definitions";
import { ClassType, InterfaceType, Variable, type TypeId } from "@types/rows/type-rows";

export function slotOf(program: Program, id: InstanceId, shape: Variable): uint32 {
    const owner = program.instance(id).application.owner;
    if (owner !== null) {
        const nominal = program.types.at(owner).shape;
        if (!is<ClassType>(nominal) || !shape.declaration.same(nominal.declaration)) {
            return program.types.argumentCount(owner) + shape.position;
        }
    }
    return shape.position;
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
    constructor(slot: uint32 | null, type: TypeId) {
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

export class Bound implements ImplicitlyCopyable {
    readonly routine: InstanceId;
    readonly slot: uint32;
    readonly witness: uint32;
    readonly first: uint32;
    constructor(routine: InstanceId, slot: uint32, witness: uint32, first: uint32) {
        this.routine = routine;
        this.slot = slot;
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

class Choices {
    readonly program: borrow<Program, program>;
    readonly groups: borrow<Representatives, groups>;
    readonly source: borrow<Definitions, source>;
    readonly positions: borrow<PairIndex, positions>;

    constructor(program: Program, groups: Representatives, source: Definitions, positions: PairIndex) {
        this.program = program;
        this.groups = groups;
        this.source = source;
        this.positions = positions;
    }

    slot(id: InstanceId, type: TypeId): uint32 | null {
        const shape = this.program.types.at(type).shape;
        if (!is<Variable>(shape) || shape.asked) {
            return null;
        }
        const slot = slotOf(this.program, id, shape);
        return this.positions.lookup(this.groups.routine(id).position, slot) === null ? null : slot;
    }

    actual(id: InstanceId, arg: TypeId): Term {
        const variable = this.program.types.at(arg).shape;
        if (!is<Variable>(variable)) {
            throw new Error("Expected a selected Rust contract parameter");
        }
        const position = slotOf(this.program, id, variable);
        return new Term(this.slot(id, arg), this.closed(id, position));
    }

    closed(id: InstanceId, position: uint32): TypeId {
        const app = this.program.instance(id).application;
        const owner = app.owner;
        const count: uint32 = owner === null ? 0 : this.program.types.argumentCount(owner);
        return owner !== null && position < count
            ? this.program.types.argument(owner, position)
            : this.program.at(app.actuals, position - count);
    }

    forwarded(edge: Forwarding, slot: uint32): uint32 | null {
        const owner = edge.open.owner;
        const count: uint32 = owner === null ? 0 : this.program.types.argumentCount(owner);
        const type =
            owner !== null && slot < count
                ? this.program.types.argument(owner, slot)
                : this.program.types.argument(edge.open.actuals, slot - count);
        return this.slot(edge.caller, type);
    }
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
function collect(
    view: Choices,
    selection: Selection,
    witnesses: mut<List<Witness>>,
    terms: mut<List<Term>>,
    clauses: mut<List<Bound>>,
): List<Forwarding> {
    let edges = createList<Forwarding>();
    for (let i: uint32 = 0; i < view.program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        const first = view.groups.routine(id);
        const app = view.program.instance(id).application;
        const owner = app.owner;
        const width: uint32 = owner === null ? 0 : view.program.types.argumentCount(owner);
        const count = app.actuals.count + width;
        let generic = false;
        for (let j: uint32 = 0; j < count; j += 1) {
            if (view.positions.lookup(first.position, j) !== null) {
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
            const key = view.source.requirement(id, ref);
            if (key === null) {
                const open = view.source.call(id, ref);
                if (open !== null && id.same(first)) {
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
                appendRow(clauses, new Bound(id, slot, rowCount(witnesses), start));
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
            prior.slot !== bound.slot ||
            groups.at(prior.witness) !== groups.at(bound.witness)
        ) {
            continue;
        }
        let equal = true;
        for (let j: uint32 = 0; j < count; j += 1) {
            const a = rowAt(terms, prior.first + j);
            const b = rowAt(terms, bound.first + j);
            const x = a.slot;
            const y = b.slot;
            if (x === null ? y !== null || !a.type.same(b.type) : y === null || x !== y) {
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

export class Bounds {
    readonly witnesses: List<Witness>;
    readonly arguments: List<Term>;
    readonly clauses: List<Bound>;
    private readonly groups: Uint32Vector;
    private readonly implementations: Uint32Vector;
    private readonly fallible: PairIndex;

    fails(key: RequirementKey): boolean {
        return this.fallible.lookup(key.member.position, 0) !== null;
    }

    constructor(
        program: Program,
        selection: Selection,
        source: Definitions,
        groups: Representatives,
        positions: PairIndex,
    ) {
        const view = new Choices(program, groups, source, positions);
        let witnesses = createList<Witness>();
        let terms = createList<Term>();
        let direct = createList<Bound>();
        const edges = collect(view, selection, witnesses, terms, direct);
        const implementations = applications(program, witnesses, terms);
        const sets = contracts(witnesses, implementations);
        let clauses = createList<Bound>();
        for (let i: uint32 = 0; i < rowCount(direct); i += 1) {
            const bound = rowAt(direct, i);
            const head = contract(program, rowAt(witnesses, bound.witness).requirement);
            include(clauses, bound, sets, terms, head.actuals.count);
        }
        // Every new clause is visited once, including clauses on recursive edges.
        for (let i: uint32 = 0; i < rowCount(clauses); i += 1) {
            const bound: Bound = rowAt(clauses, i);
            const head = contract(program, rowAt(witnesses, bound.witness).requirement);
            for (let j: uint32 = 0; j < rowCount(edges); j += 1) {
                const edge = rowAt(edges, j);
                if (!groups.routine(edge.target).same(bound.routine)) {
                    continue;
                }
                const slot = view.forwarded(edge, bound.slot);
                if (slot === null) {
                    continue;
                }
                const start = rowCount(terms);
                for (let k: uint32 = 0; k < head.actuals.count; k += 1) {
                    const old: Term = rowAt(terms, bound.first + k);
                    const origin = old.slot;
                    const mapped = origin === null ? null : view.forwarded(edge, origin);
                    const actual = origin === null ? old.type : view.closed(edge.target, origin);
                    appendRow(terms, new Term(mapped, actual));
                }
                include(clauses, new Bound(edge.caller, slot, bound.witness, start), sets, terms, head.actuals.count);
            }
        }
        let fallible = new PairIndex();
        const host = new Host();
        for (let i: uint32 = 0; i < rowCount(witnesses); i += 1) {
            const witness = rowAt(witnesses, i);
            const target = selection.facts.bodies.instance(witness.target);
            if (selection.body(target, host).signature.fails) {
                fallible.insert(witness.requirement.member.position, 0, 1);
            }
        }
        this.fallible = move(fallible);
        this.groups = move(sets);
        this.implementations = move(implementations);
        this.witnesses = move(witnesses);
        this.arguments = move(terms);
        this.clauses = move(clauses);
    }
    group(index: uint32): uint32 {
        return this.groups.at(index);
    }
    same(left: uint32, right: uint32): boolean {
        return this.implementations.at(left) === this.implementations.at(right);
    }
}
