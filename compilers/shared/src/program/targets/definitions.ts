import { IdList } from "../../base/identity/list.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { type BindingRef, ExpressionRef, StatementRef, Point } from "../../core/bodies/structure.js";
import {
    type ExternalId,
    type InstanceId,
    InstanceKey,
    RequirementKey,
    ExternalKey,
    ClosureKey,
} from "../../core/storage/key.js";
import {
    Error,
    is,
    move,
    type ImplicitlyCopyable,
    type borrow,
    type mut,
    type origins,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, exchangeRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { kindNominal, kindRecord, kindUnion, type Kind } from "../../types/domains/domains.js";
import {
    ClassType,
    Claim,
    InterfaceType,
    SelfType,
    Variable,
    StaticValue,
    ConstructorType,
    type TypeId,
    type TypeRow,
} from "../../types/rows/type-rows.js";
import { MachineTarget, projection as machineProjection } from "../../core/operations/machine.js";
import type { OperationRow } from "../../core/operations/operation.js";
import type { Demand } from "../rows/demand.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { Body, TemplateTypes } from "../../core/bodies/body.js";
import type { Program, StaticContract } from "../rows/program.js";
import { Call, Compare, type ExpressionKind } from "../../core/bodies/expressions.js";
import type { End } from "./control/cleanup.js";
import type { Use, Suspension } from "./control/events.js";
import {
    Host,
    type Invocation,
    type Target,
    Callable,
    DispatchSlot,
    Result,
    type SelectedBody,
    type Storage,
} from "./control/bodies.js";
import { familyLoans, RequirementFailures } from "./family-loans.js";
import { Written } from "./publication/written.js";
import type { Selection } from "./publication/select.js";
import { arm, families, SharedShape } from "./families.js";
import { TypeKeys } from "./type-keys.js";
import { UnionNames } from "./unions.js";

export type Subject = InstanceId | TypeId;

export class EndRequirement implements ImplicitlyCopyable {
    readonly needed: boolean;
    readonly fails: boolean;
    constructor(needed: boolean, fails: boolean) {
        this.needed = needed;
        this.fails = fails;
    }
}

export class BranchChoice implements ImplicitlyCopyable {
    readonly point: Point;
    constructor(point: Point) {
        this.point = point;
    }
}

export class UnrepresentableParameter implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) {
        this.position = position;
    }
}

export class DomainChoice implements ImplicitlyCopyable {}

export class ExitChoice implements ImplicitlyCopyable {
    readonly entry: uint32;
    readonly ordinal: uint32;
    constructor(entry: uint32, ordinal: uint32) {
        this.entry = entry;
        this.ordinal = ordinal;
    }
}

export class TargetLimit implements ImplicitlyCopyable {
    readonly key: uint32;
    constructor(key: uint32) {
        this.key = key;
    }
}

export type Split = BranchChoice | UnrepresentableParameter | DomainChoice | ExitChoice | TargetLimit;

// Instantiation can introduce private variables after the written binders
// (in particular for the holes of a type constructor). Only the parameters
// published with the declaration are arguments of a source application.
function parameterOf(program: Program, declaration: DeclarationId, position: uint32): TypeId | null {
    const type = program.types.parameterAt(declaration, position);
    return type === null || program.parameterName(type) === null ? null : type;
}

// Closed evidence is retained even when the writer proves the same native
// link. The declaration fixes parameter obligations and safety conditions.
function sameExternal(program: Program, id: ExternalId, first: ExternalId): boolean {
    const left = program.external(id);
    const right = program.external(first);
    const pattern = left.pattern;
    const other = right.pattern;
    if (
        pattern === null ||
        other === null ||
        !pattern.same(other) ||
        !left.origin.node.same(right.origin.node) ||
        left.overload !== right.overload ||
        left.rules.id !== right.rules.id ||
        left.rules.unsafe !== right.rules.unsafe
    ) {
        return false;
    }
    const a = left.signature;
    const b = right.signature;
    if (
        a.receiver !== b.receiver ||
        a.inputs.count !== b.inputs.count ||
        !a.content.same(b.content) ||
        !a.origins.same(b.origins)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < a.inputs.count; i += 1) {
        const input = program.input(program.at(a.inputs, i));
        if (!input.content.same(program.input(program.at(b.inputs, i)).content)) {
            return false;
        }
    }
    const x = left.rules.effects;
    const y = right.rules.effects;
    const end = x.ends;
    const otherEnd = y.ends;
    return (
        x.mayFail === y.mayFail &&
        x.executionMayFail === y.executionMayFail &&
        x.closeMayFail === y.closeMayFail &&
        (end === null ? otherEnd === null : otherEnd !== null && end === otherEnd) &&
        x.independent === y.independent &&
        x.needsExecutor === y.needsExecutor &&
        x.statedWork === y.statedWork &&
        x.fixed === y.fixed &&
        x.noResultCalls === y.noResultCalls &&
        (left.deviceBody === null) === (right.deviceBody === null)
    );
}

export class ExternalForms {
    private readonly entries: PairIndex;

    constructor(program: Program, proposed: PairIndex) {
        let entries = new PairIndex();
        for (let i: uint32 = 0; i < proposed.count(); i += 1) {
            const id = new Id<ExternalKey>(proposed.leftAt(i));
            const first = new Id<ExternalKey>(proposed.valueAt(i));
            const root = proposed.lookup(first.position, 0);
            if (proposed.rightAt(i) !== 0 || root === null || root !== first.position) {
                throw new Error("Missing native operation representative");
            }
            if (sameExternal(program, id, first)) {
                entries.insert(id.position, 0, first.position);
            }
        }
        this.entries = move(entries);
    }

    representative(id: ExternalId): ExternalId | null {
        const first = this.entries.lookup(id.position, 0);
        return first === null ? null : new Id<ExternalKey>(first);
    }
}

// A native form can have both calling conventions. Choose one representative
// for each, irrespective of which application the target encountered first.
function selectedLinks(program: Program, selected: Selection, links: ExternalForms | null): PairIndex {
    let result = new PairIndex();
    if (links === null) {
        return move(result);
    }
    let heads = new PairIndex();
    for (let i: uint32 = 0; i < program.externals(); i += 1) {
        const id = new Id<ExternalKey>(i);
        const first = links.representative(id);
        if (first !== null) {
            const mode: uint32 = selected.facts.needsExecutorExternal(id) ? 1 : 0;
            const prior = heads.insert(first.position, mode, i);
            result.insert(i, 0, prior ?? i);
        }
    }
    return move(result);
}

class DefinitionScope {
    readonly program: borrow<Program, program>;
    readonly selected: borrow<Selection, selected>;
    readonly sources: Uint32Vector;
    readonly links: PairIndex;

    constructor(program: Program, selected: Selection, links: owned<ExternalForms | null>) {
        this.program = program;
        this.selected = selected;
        this.sources = families(program, selected);
        this.links = selectedLinks(program, selected, links);
    }

    external(id: ExternalId): ExternalId | null {
        const first = this.links.lookup(id.position, 0);
        return first === null ? null : new Id<ExternalKey>(first);
    }

    argument(subject: Subject, parameter: TypeId): TypeId | null {
        const shape = this.program.types.at(parameter).shape;
        if (!is<Variable>(shape) || shape.asked) {
            return null;
        }
        const declared = parameterOf(this.program, shape.declaration, shape.position);
        if (declared === null || !declared.same(parameter)) {
            return null;
        }
        if (is<Id<InstanceKey>>(subject)) {
            const key = this.program.instance(subject).application;
            const owner = this.program.generic(subject);
            if (owner !== null && owner.same(shape.declaration) && shape.position < key.actuals.count) {
                return this.program.at(key.actuals, shape.position);
            }
            const receiver = key.owner;
            return receiver === null ? null : this.member(receiver, shape);
        }
        return this.member(subject, shape);
    }

    private member(subject: TypeId, binder: Variable): TypeId | null {
        const owner = ownerOf(this.program, subject);
        return owner !== null &&
            owner.same(binder.declaration) &&
            binder.position < this.program.types.argumentCount(subject)
            ? this.program.types.argument(subject, binder.position)
            : null;
    }

    end(subject: Subject, parameter: TypeId): EndRequirement {
        const actual = this.argument(subject, parameter);
        if (actual === null) {
            throw new Error("Expected a parameter of this application");
        }
        const fails = this.selected.facts.failures.release(actual);
        return new EndRequirement(fails || this.selected.facts.ends.visible(actual), fails);
    }
}

// A missing row is an unrelated parameter. The three ordered states are
// no work, total end and fallible end. Join only inside a final partition.
class Requirements {
    private bounds: PairIndex;
    private levels: Uint32Vector;

    constructor() {
        this.bounds = new PairIndex();
        this.levels = new Uint32Vector(0xffff_ffff);
    }

    include(
        this: mut<Requirements>,
        scope: DefinitionScope,
        group: uint32,
        subject: Subject,
        owner: DeclarationId | null,
    ): void {
        if (owner === null) {
            return;
        }
        for (let i: uint32 = 0; ; i += 1) {
            const parameter = parameterOf(scope.program, owner, i);
            if (parameter === null) {
                return;
            }
            const value = scope.end(subject, parameter);
            const level: uint32 = value.fails ? 2 : value.needed ? 1 : 0;
            const index = this.bounds.lookup(group, parameter.position);
            if (index === null) {
                const next = this.bounds.count();
                this.bounds.insert(group, parameter.position, next);
                this.levels.append(level);
            } else if (this.levels.at(index) < level) {
                this.levels.replace(index, level);
            }
        }
    }

    end(group: uint32, parameter: TypeId): EndRequirement {
        const index = this.bounds.lookup(group, parameter.position);
        if (index === null) {
            throw new Error("Expected a parameter of this written group");
        }
        const level = this.levels.at(index);
        return new EndRequirement(level !== 0, level === 2);
    }
}

// A representative with every handler can supply the written control flow directly.
// Rank only after partitioning, so this choice cannot split a recursive group.
function witness(scope: DefinitionScope | null, member: uint32): uint32 {
    if (scope === null) {
        return 0;
    }
    const index = scope.program.rows.writtenAt.lookup(member, 0);
    if (index !== null && scope.program.rows.written.at(new Id<Verified>(index)).body.rows.joinedFailures()) {
        return 2;
    }
    return scope.selected.body(member, new Host()).signature.fails ? 0 : 1;
}

// A partition names its first member in program order. Keep ranking separate:
// changing the spelling of a representative cannot affect a recursive decision.
class Partition {
    members: Uint32Vector;
    groups: Uint32Vector;
    reasons: List<Split | null>;

    constructor(size: uint32) {
        this.members = new Uint32Vector(size);
        let groups = new Uint32Vector(size);
        let reasons = createList<Split | null>();
        for (let i: uint32 = 0; i < size; i += 1) {
            groups.append(i);
            appendRow<Split | null>(reasons, null);
        }
        this.groups = move(groups);
        this.reasons = move(reasons);
    }

    include(this: mut<Partition>, origins: mut<PairIndex>, position: uint32, key: uint32, split: uint32): void {
        const first = origins.insert(key, split, position);
        this.members.append(position);
        if (first !== null) {
            this.groups.replace(position, first);
        }
    }

    rank(this: mut<Partition>, ranks: Uint32Vector | null, scope: DefinitionScope | null): void {
        let preferred = zeros(this.groups.count());
        for (let i: uint32 = 0; i < this.members.count(); i += 1) {
            const member = this.members.at(i);
            const group = this.groups.at(member);
            const prior = preferred.at(group);
            const quality = witness(scope, member);
            const last = prior === 0 ? quality : witness(scope, prior - 1);
            if (
                prior === 0 ||
                quality < last ||
                (quality === last && ranks !== null && ranks.at(member) < ranks.at(prior - 1))
            ) {
                preferred.replace(group, member + 1);
            }
        }
        for (let i: uint32 = 0; i < this.members.count(); i += 1) {
            const member = this.members.at(i);
            const group = this.groups.at(member);
            const best = preferred.at(group) - 1;
            if (best === member && member !== group) {
                const reason: Split | null = rowAt(this.reasons, group);
                const chosen =
                    scope !== null && is<BranchChoice>(reason)
                        ? site(scope.selected.body(best, new Host()), reason.point)
                        : reason;
                exchangeRow<Split | null>(this.reasons, best, chosen);
            }
            this.groups.replace(member, best);
        }
    }
}

// Intern the ordered decisions of an application. The first edge with
// another answer gives the reason for a new group. A shared prefix is
// represented once, including when several methods call each other.
class Decisions {
    private edges: PairIndex;
    private first: PairIndex;
    private reasons: List<Split | null>;
    private prefix: uint32;
    private reason: Split | null;

    constructor() {
        this.edges = new PairIndex();
        this.first = new PairIndex();
        this.reasons = createList<Split | null>();
        this.prefix = 0;
        this.reason = null;
    }

    start(this: mut<Decisions>, group: uint32): void {
        this.prefix = 0;
        this.reason = null;
        this.add(group, null);
    }

    add(this: mut<Decisions>, value: uint32, reason: Split | null): void {
        const index = this.edges.count();
        const prior = this.edges.insert(this.prefix, value, index);
        if (prior !== null) {
            this.prefix = prior + 1;
            return;
        }
        const other = this.first.insert(this.prefix, 0, index);
        if (other !== null && this.prefix !== 0) {
            const previous: Split | null = rowAt(this.reasons, other);
            this.reason = reason ?? previous;
            if (this.reason === null) {
                throw new Error("Missing reason for a written group");
            }
        }
        appendRow<Split | null>(this.reasons, reason);
        this.prefix = index + 1;
    }

    key(): uint32 {
        return this.prefix;
    }

    split(): Split | null {
        return this.reason;
    }
}

function candidates(program: Program, selected: Selection): Partition {
    let result = new Partition(program.instances());
    let origins = new PairIndex();
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        if (!selected.facts.index.body(i) || selected.facts.index.entry(id)) {
            continue;
        }
        const instance = program.instance(id);
        const source: borrow<TemplateTypes | null> = instance.code.body.rows.template;
        const key = instance.application;
        if (source !== null && (key.owner !== null || key.actuals.count !== 0)) {
            result.include(origins, i, instance.origin.node.position, 0);
        }
    }
    return move(result);
}

function layouts(program: Program, selected: Selection, sources: Uint32Vector): Partition {
    let wanted = zeros(program.types.count());
    const demands: borrow<List<Demand>> = selected.facts.demand;
    for (let i: uint32 = 0; i < rowCount(demands); i += 1) {
        const subject = rowAt(demands, i).subject;
        if (is<Id<TypeRow>>(subject)) {
            wanted.replace(subject.position, 1);
        }
    }
    let result = new Partition(program.types.count());
    let origins = new PairIndex();
    for (let i: uint32 = 0; i < wanted.count(); i += 1) {
        const source = sources.at(i);
        if (source !== 0) {
            result.include(origins, i, source - 1, 1);
            continue;
        }
        const type = new Id<TypeRow>(i);
        if (
            wanted.at(i) !== 0 &&
            program.types.kind(type).same(kindNominal) &&
            program.types.argumentCount(type) !== 0 &&
            program.classLayout(type) !== null
        ) {
            result.include(origins, i, program.types.nominalOwner(type).position, 0);
        }
    }
    return move(result);
}

function storage(scope: DefinitionScope, keys: Uint32Vector | null): Partition {
    let types = layouts(scope.program, scope.selected, scope.sources);
    if (keys === null) {
        return move(types);
    }
    let first = new PairIndex();
    let origins = new PairIndex();
    for (let i: uint32 = 0; i < keys.count(); i += 1) {
        const key = keys.at(i);
        const kind = scope.program.types.kind(new Id<TypeRow>(i));
        if (key !== 0 && !kind.same(kindRecord) && !kind.same(kindUnion)) {
            throw new Error("Only records and unions accept layout keys");
        }
        const source = types.groups.at(i);
        const prior = first.insert(source, 0, key);
        const representative = origins.insert(source, key, i);
        if (representative !== null) {
            types.groups.replace(i, representative);
        } else if (prior !== null) {
            exchangeRow<Split | null>(types.reasons, i, new TargetLimit(key === 0 ? prior : key));
            types.groups.replace(i, i);
        }
    }
    return move(types);
}

function site(body: SelectedBody, point: Point): BranchChoice {
    const node = point.node;
    const local: StatementRef | ExpressionRef = is<StatementRef>(node)
        ? new StatementRef(body.owner, node.position)
        : body.expressionRef(node.position);
    return new BranchChoice(new Point(local, point.phase));
}

function choices(scope: DefinitionScope, body: SelectedBody, id: InstanceId, path: mut<Decisions>): void {
    const instance = scope.program.instance(id);
    const code: borrow<Body> = instance.code.body;
    const source: borrow<TemplateTypes | null> = code.rows.template;
    if (source === null) {
        throw new Error("Expected a checked template");
    }
    const actuals = instance.application.actuals;
    for (let i: uint32 = 0; i < actuals.count; i += 1) {
        const actual = scope.program.at(actuals, i);
        const shape = scope.program.types.at(actual).shape;
        if (is<StaticValue>(shape) || is<ConstructorType>(shape)) {
            path.add(actual.position, new UnrepresentableParameter(i));
        }
    }
    const tree = code.structure();
    const count = rowCount(source.choices);
    for (let i: uint32 = 0; i < count; i += 1) {
        const decision = rowAt(source.choices, i);
        const at = decision.destination;
        const reason =
            at < rowCount(tree.links)
                ? site(body, tree.link(new Id<OperationRow>(at)).point)
                : new BranchChoice(new Point(body.root, 0));
        path.add(decision.source + 1, reason);
        path.add(decision.yes ? 1 : 0, reason);
    }
    path.add(0, null);
}

function suppliers(scope: DefinitionScope, path: mut<Decisions>, call: Invocation, reason: BranchChoice): void {
    const target: borrow<Target> = call.target;
    for (let i: uint32 = 0; i < rowCount(call.suppliers); i += 1) {
        const set = rowAt(call.suppliers, i);
        if (
            set === null ||
            rowCount(set) === 0 ||
            (is<MachineTarget>(target) &&
                machineProjection(target) === null &&
                target.storedInput(scope.program.types, i) === null)
        ) {
            continue;
        }
        path.add(i + 1, reason);
        path.add(rowCount(set), reason);
        for (let j: uint32 = 0; j < rowCount(set); j += 1) {
            const item = rowAt(set, j);
            path.add(item.invocation, reason);
            path.add(item.callExecutor ? 1 : 0, reason);
            path.add(item.endExecutor ? 1 : 0, reason);
            path.add(item.ownerExecutor ? 1 : 0, reason);
        }
    }
    path.add(0, reason);
}

function dependency(path: mut<Decisions>, known: Partition, position: uint32, site: BranchChoice): void {
    const group = known.groups.at(position);
    const reason: Split | null = rowAt(known.reasons, group);
    path.add(group, reason === null || is<BranchChoice>(reason) || is<ExitChoice>(reason) ? site : reason);
}

function calls(
    scope: DefinitionScope,
    path: mut<Decisions>,
    body: SelectedBody,
    prior: Partition,
    identities: mut<TypeKeys>,
): void {
    const id = new Id<InstanceKey>(body.number);
    const open: borrow<TemplateTypes | null> = scope.program.instance(id).code.body.rows.template;
    if (open === null || rowCount(open.calls) !== body.expressionCount()) {
        throw new Error("Missing open call positions");
    }
    identities.start(scope.program, body, open);
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        const ref = body.expressionRef(i);
        const row = body.expression(ref);
        const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
        if (!row.reachable || !is<Call<Use, Invocation>>(call)) {
            continue;
        }
        const reason = new BranchChoice(new Point(ref, 0));
        path.add(i + 1, reason);
        const target: borrow<Target> = call.target.target;
        if (!is<Host>(call.target.domain)) {
            path.add(1, new DomainChoice());
        } else {
            path.add(0, new DomainChoice());
        }
        suppliers(scope, path, call.target, reason);
        if (is<Id<InstanceKey>>(target)) {
            const source = rowAt(open.calls, i);
            if (!is<RequirementKey>(source)) {
                identities.forward(i, target.position);
                const key = scope.program.instance(target).application;
                // Without quotation arguments the owner and actual types identify
                // one application of the declaration selected by the open call.
                if (
                    !is<InstanceKey>(source) ||
                    source.made() ||
                    source.quotes !== null ||
                    (key.owner === null && key.actuals.count === 0)
                ) {
                    dependency(path, prior, target.position, reason);
                }
            }
        } else if (is<Id<ExternalKey>>(target)) {
            const shared = scope.external(target);
            path.add(shared === null ? target.position : shared.position, reason);
        } else if (is<Id<ClosureKey>>(target)) {
            path.add(target.position, reason);
        } else if (is<Callable>(target) || is<DispatchSlot>(target)) {
            path.add(body.number, reason);
        }
    }
    path.add(0, null);
}

class Solver {
    private readonly scope: borrow<DefinitionScope, scope>;
    private readonly keys: borrow<Uint32Vector | null, keys>;
    private identities: Uint32Vector;
    changed: boolean;

    constructor(scope: DefinitionScope, keys: Uint32Vector | null) {
        this.scope = scope;
        this.keys = keys;
        this.identities = zeros(scope.program.instances());
        this.changed = false;
    }

    pass(this: mut<Solver>, prior: Partition): Partition {
        this.changed = false;
        let identities = new TypeKeys(this.identities);
        let selected = zeros(prior.groups.count());
        let paths = new Decisions();
        let next = new Partition(prior.groups.count());
        let origins = new PairIndex();
        const keys: borrow<Uint32Vector | null> = this.keys;
        for (let i: uint32 = 0; i < prior.members.count(); i += 1) {
            const position = prior.members.at(i);
            const first = prior.groups.at(position);
            const id = new Id<InstanceKey>(position);
            const body = this.scope.selected.body(position, new Host());
            paths.start(first);
            choices(this.scope, body, id, paths);
            calls(this.scope, paths, body, prior, identities);
            const identity = identities.key();
            selected.replace(position, identity);
            if (identity !== this.identities.at(position)) {
                this.changed = true;
            }
            paths.add(identity, identity === 0 ? null : new UnrepresentableParameter(identities.first));
            if (keys !== null) {
                const key = keys.at(position);
                paths.add(key, key === 0 ? null : new TargetLimit(key));
            }
            next.include(origins, position, first, paths.key());
            if (next.groups.at(position) === position) {
                const reason = position === first ? rowAt(prior.reasons, first) : paths.split();
                if (position !== first) {
                    this.changed = true;
                    if (reason === null) {
                        throw new Error("Unexplained method split");
                    }
                }
                exchangeRow<Split | null>(next.reasons, position, reason);
            }
        }
        this.identities = move(selected);
        return move(next);
    }
}

function requirements(scope: DefinitionScope, types: Partition, bodies: Partition): Requirements {
    const program: borrow<Program> = scope.program;
    let result = new Requirements();
    for (let i: uint32 = 0; i < types.members.count(); i += 1) {
        const position = types.members.at(i);
        const id = new Id<TypeRow>(position);
        result.include(scope, types.groups.at(position), id, ownerOf(program, id));
    }
    for (let i: uint32 = 0; i < bodies.members.count(); i += 1) {
        const position = bodies.members.at(i);
        const id = new Id<InstanceKey>(position);
        const receiver = program.instance(id).application.owner;
        const group = types.groups.count() + bodies.groups.at(position);
        if (receiver !== null) {
            result.include(scope, group, id, ownerOf(program, receiver));
        }
        result.include(scope, group, id, ownerOf(program, id));
    }
    return move(result);
}

export type { Representatives };

class Representatives {
    private readonly types: Partition;
    private readonly bodies: Partition;
    private readonly requirements: Requirements;
    private readonly forms: Written;

    private readonly raised: PairIndex;
    private readonly failures: RequirementFailures;

    constructor(scope: DefinitionScope, types: owned<Partition>, bodies: owned<Partition>) {
        let failures = new RequirementFailures();
        this.raised = familyLoans(scope.program, scope.selected, bodies.groups, failures);
        this.failures = move(failures);
        this.requirements = requirements(scope, types, bodies);
        this.forms = new Written(scope.program, scope.selected, bodies.groups);
        this.types = move(types);
        this.bodies = move(bodies);
    }

    private additional(node: uint32 | null, bit: uint32): boolean {
        return node !== null && this.raised.lookup(node, bit) !== null;
    }

    storedLoan(place: Storage | Result): boolean {
        if (is<Result>(place)) {
            return place.storedLoan || this.additional(place.loanNode, 0);
        }
        return place.storedLoan || this.additional(place.loanNode, 0);
    }

    interfaceLoan(place: Storage | Result): boolean {
        if (is<Result>(place)) {
            return place.interfaceLoan || this.additional(place.loanNode, 1);
        }
        return place.interfaceLoan || this.additional(place.loanNode, 1);
    }

    requirementFails(key: RequirementKey): boolean {
        return this.failures.member(key);
    }

    requirementCallFails(body: SelectedBody, ref: ExpressionRef): boolean {
        body.expression(ref);
        const key = body.id;
        return (
            is<Id<InstanceKey>>(key) &&
            is<Host>(body.domain) &&
            this.failures.call(this.bodies.groups.at(key.position), ref.position)
        );
    }

    reason(subject: Subject): Split | null {
        return is<Id<InstanceKey>>(subject)
            ? rowAt(this.bodies.reasons, this.routine(subject).position)
            : rowAt(this.types.reasons, this.layout(subject).position);
    }

    end(subject: Subject, parameter: TypeId): EndRequirement {
        const group = is<Id<InstanceKey>>(subject)
            ? this.types.groups.count() + this.routine(subject).position
            : this.layout(subject).position;
        return this.requirements.end(group, parameter);
    }

    implementation(selected: Selection, id: InstanceId): borrow<SelectedBody, this | selected> {
        return this.forms.implementation(selected, id.position);
    }

    written(selected: Selection, id: InstanceId): borrow<SelectedBody, this | selected> {
        return this.forms.body(selected, this.routine(id).position);
    }

    choices(id: InstanceId, ref: ExpressionRef): List<InstanceId> {
        return this.forms.choices(this.routine(id).position, ref);
    }

    routine(id: InstanceId): InstanceId {
        return new Id<InstanceKey>(this.bodies.groups.at(id.position));
    }

    layout(type: TypeId): TypeId {
        return new Id<TypeRow>(this.types.groups.at(type.position));
    }
}

function solve(
    scope: DefinitionScope,
    layoutKeys: Uint32Vector | null,
    routineKeys: Uint32Vector | null,
    layoutRanks: Uint32Vector | null,
    routineRanks: Uint32Vector | null,
): Representatives {
    let types = storage(scope, layoutKeys);
    let bodies = candidates(scope.program, scope.selected);
    let solver = new Solver(scope, routineKeys);
    while (true) {
        bodies = solver.pass(bodies);
        if (!solver.changed) {
            break;
        }
    }
    if (layoutRanks !== null && routineRanks !== null) {
        types.rank(layoutRanks, null);
    }
    bodies.rank(routineRanks, scope);
    return new Representatives(scope, move(types), move(bodies));
}

export class Formal {
    readonly type: TypeId;
    readonly name: string | null;
    readonly contracts: IdList<TypeRow>;
    readonly complete: boolean;

    constructor(program: Program, type: TypeId) {
        this.type = type;
        this.name = program.parameterName(type);
        const facts = program.types.bounds.conditions(type);
        let contracts = new IdList<TypeRow>();
        let complete = true;
        for (let i: uint32 = 0; i < rowCount(facts); i += 1) {
            const shape = program.types.at(rowAt(facts, i).predicate).shape;
            if (is<Claim>(shape)) {
                contracts.append(shape.contract);
            } else {
                complete = false;
            }
        }
        this.contracts = move(contracts);
        this.complete = complete;
    }
}

function ownerOf(program: Program, subject: InstanceId | TypeId | DeclarationId): DeclarationId | null {
    if (is<Id<InstanceKey>>(subject)) {
        return program.generic(subject);
    }
    if (is<Id<TypeRow>>(subject)) {
        const shape = program.types.at(subject).shape;
        if (is<SelfType>(shape)) {
            return shape.owner;
        }
        if (is<ClassType>(shape)) {
            return shape.declaration;
        }
        return is<InterfaceType>(shape) ? shape.declaration : null;
    }
    return subject;
}

// Preserve the selected sites. Definitions supplies the open expressions
// and calls, and the selected body supplies their closed witnesses.
export class OperationSites {
    readonly ends: List<End>;
    readonly copies: List<ExpressionRef>;
    readonly comparisons: List<ExpressionRef>;
    readonly calls: List<ExpressionRef>;

    constructor(body: SelectedBody) {
        let copies = createList<ExpressionRef>();
        let comparisons = createList<ExpressionRef>();
        let calls = createList<ExpressionRef>();
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            const row = body.expression(ref);
            if (!row.reachable) {
                continue;
            }
            if (row.copied) {
                appendRow(copies, ref);
            }
            if (is<Compare<Use>>(row.kind)) {
                appendRow(comparisons, ref);
            } else if (is<Call<Use, Invocation>>(row.kind)) {
                appendRow(calls, ref);
            }
        }
        this.ends = body.endingUses();
        this.copies = move(copies);
        this.comparisons = move(comparisons);
        this.calls = move(calls);
    }
}

export class Definitions {
    private readonly scope: origins<DefinitionScope, program | selected>;
    readonly groups: Representatives;
    private readonly names: UnionNames;

    constructor(program: Program, selected: Selection, links: owned<ExternalForms | null>) {
        const scope = new DefinitionScope(program, selected, move(links));
        this.groups = solve(scope, null, null, null, null);
        this.names = new UnionNames(program, selected);
        this.scope = move(scope);
    }

    external(id: ExternalId): ExternalId | null {
        return this.scope.external(id);
    }

    formals(subject: InstanceId | TypeId | DeclarationId): List<Formal> {
        let result = createList<Formal>();
        const owner = ownerOf(this.scope.program, subject);
        if (owner !== null) {
            for (let i: uint32 = 0; ; i += 1) {
                const type = parameterOf(this.scope.program, owner, i);
                if (type === null) {
                    break;
                }
                appendRow(result, new Formal(this.scope.program, type));
            }
        }
        return move(result);
    }

    argument(subject: Subject, parameter: TypeId): TypeId | null {
        return this.scope.argument(subject, parameter);
    }

    end(subject: Subject, parameter: TypeId): EndRequirement {
        return this.scope.end(subject, parameter);
    }

    contract(type: TypeId): borrow<StaticContract | null, this> {
        const owner = ownerOf(this.scope.program, type);
        return this.scope.program.rows.contract(owner);
    }

    receiver(id: InstanceId): TypeId | null {
        const body = this.scope.selected.body(id.position, new Host());
        const receiver = body.signature.receiver;
        return receiver === null ? null : body.binding(receiver).declared;
    }

    result(id: InstanceId): TypeId | null {
        const open: borrow<TemplateTypes | null> = this.scope.program.instance(id).code.body.rows.template;
        return open === null || open.result === null ? null : (open.signature ?? open.result);
    }

    operations(id: InstanceId): OperationSites {
        return new OperationSites(this.scope.selected.body(id.position, new Host()));
    }

    binding(id: InstanceId, ref: BindingRef): TypeId | null {
        return this.scope.selected.body(id.position, new Host()).binding(ref).declared;
    }

    expression(id: InstanceId, ref: ExpressionRef): TypeId | null {
        this.scope.selected.body(id.position, new Host()).expression(ref);
        const open: borrow<TemplateTypes | null> = this.scope.program.instance(id).code.body.rows.template;
        return open === null ? null : open.expressions.at(ref.position);
    }

    private target(id: InstanceId, ref: ExpressionRef): InstanceKey | RequirementKey | null {
        this.scope.selected.body(id.position, new Host()).expression(ref);
        const open: borrow<TemplateTypes | null> = this.scope.program.instance(id).code.body.rows.template;
        return open === null ? null : rowAt(open.calls, ref.position);
    }

    call(id: InstanceId, ref: ExpressionRef): InstanceKey | null {
        const key = this.target(id, ref);
        return is<InstanceKey>(key) ? key : null;
    }

    requirement(id: InstanceId, ref: ExpressionRef): RequirementKey | null {
        const key = this.target(id, ref);
        return is<RequirementKey>(key) ? key : null;
    }

    private shape(type: TypeId, kind: Kind): origins<SharedShape | null, this> {
        const source = this.scope.sources.at(type.position);
        return source === 0 || !this.scope.program.types.kind(type).same(kind)
            ? null
            : new SharedShape(this.scope.program, new Id<TypeRow>(source - 1));
    }

    union(type: TypeId): origins<SharedShape | null, this> {
        return this.shape(type, kindUnion);
    }

    // The open record that this record comes from: Row<K, V> for { key: string, value: uint32 }.
    record(type: TypeId): origins<SharedShape | null, this> {
        return this.shape(type, kindRecord);
    }

    unionName(type: TypeId): string {
        return this.names.name(this.scope.program, this.scope.selected, this.scope.sources, type);
    }

    arm(union: TypeId, member: TypeId): TypeId | null {
        return arm(this.scope.program.types, union, member);
    }

    // The keys separate, they never join. The member with the lowest rank represents its group.
    refine(
        layoutKeys: Uint32Vector,
        routineKeys: Uint32Vector,
        layoutRanks: Uint32Vector,
        routineRanks: Uint32Vector,
    ): Representatives {
        const types = this.scope.program.types.count();
        const bodies = this.scope.program.instances();
        if (
            layoutKeys.count() !== types ||
            layoutRanks.count() !== types ||
            routineKeys.count() !== bodies ||
            routineRanks.count() !== bodies
        ) {
            throw new Error("Expected one refinement key and rank per type and routine");
        }
        return solve(this.scope, layoutKeys, routineKeys, layoutRanks, routineRanks);
    }
}
