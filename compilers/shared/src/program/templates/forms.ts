import { Background } from "../../core/operations/control.js";
import { IdList } from "../../base/identity/list.js";
import type { Part, References } from "../../instances/part.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { ProgramRows } from "../rows/program.js";
import type { Proof } from "./templates.js";
import { Groups } from "./groups.js";
import { Demands } from "../../verify/places/demands.js";
import { Threads } from "../../verify/obligations/threads.js";
import { askRight, Course } from "../../verify/effects/course.js";
import { outcomeOf } from "../../verify/effects/outcome.js";
import type { Demand } from "../applications/demand.js";
import { origins } from "../applications/instantiate.js";
import { kindVoid } from "../../types/domains/domains.js";
import { type Point, ExpressionRef, samePoint } from "../../core/bodies/structure.js";
import { Write } from "../../core/operations/transfer.js";
import { Test } from "../../core/operations/compute.js";
import { MachineTarget } from "../../core/operations/machine.js";
import { Call as InvocationNode, type ExpressionKind } from "../../core/bodies/expressions.js";
import type { Child, ExpressionRow, OpenScalar, OpenQuotation, Pause } from "../../core/bodies/links.js";
import { Call, EvaluationTarget, type Target, releasedElement } from "../../core/operations/call.js";
import { releaseFails } from "../../verify/obligations/fallible.js";
import type { OperationRow } from "../../core/operations/operation.js";
import type { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import {
    EvaluationInputs,
    type Body,
    type TemplateTypes,
    joinedStorage,
    joinedRelease,
    joinedFallible,
} from "../../core/bodies/body.js";
import type { BodyStamps } from "../../core/bodies/structure.js";
import { Scalar } from "../../types/domains/value.js";
import type { Shared } from "../applications/instantiate.js";
import type { Types } from "../../types/formation/formation.js";
import {
    type Constant,
    type ConstantId,
    type SymbolicValue,
    TypeKeyConstant,
    StaticConstant,
    TextConstant,
    ScalarConstant,
    AbsentConstant,
    AggregateConstant,
    FilledConstant,
    CallableConstant,
} from "../../core/storage/constant.js";
import { type BodyId, ClosureKey, ExternalKey, InstanceKey } from "../../core/storage/key.js";
import type { Slot } from "../../core/storage/slot.js";
import { chosenForm } from "../../instances/tidy.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { TypeId, TypeRange, TypeRow } from "../../types/rows/type-rows.js";
import type { Effects } from "../../verify/effects/effects.js";
import { dutyPlain, dutyRelease } from "../../verify/state/evidence.js";
import { Facts, Group, type Pending, Projected } from "../applications/pending.js";
import { BodyEvidence } from "../applications/sites.js";

function level(course: Course, type: TypeId, view: TypeId | null): uint32 {
    const duty = course.evidence.duty(view ?? type);
    if (!duty.same(dutyRelease)) {
        return duty.same(dutyPlain) ? joinedStorage : 0;
    }
    return releaseFails(course, type) ? joinedFallible : joinedRelease;
}

// Partition by declaration. Closed proofs keep their decisions. Only the
// symbolic proof owns the two sides under their respective evidence.
function corresponds(projected: Projected): boolean {
    for (let b: uint32 = 0; b < rowCount(projected.bodies); b += 1) {
        if (rowAt(projected.bodies, b).rows.template === null) {
            return false;
        }
    }
    return true;
}

function partition(pending: Pending, facts: Facts): Uint32Vector {
    let groups = new PairIndex();
    let result = zeros(pending.published);
    for (let i: uint32 = 0; i < pending.published; i += 1) {
        const projected = rowAt(pending.groups, i);
        if (projected === null || rowCount(projected.bodies) === 0) {
            continue;
        }
        const key = facts.demand.key(i);
        if (key.made()) {
            continue;
        }
        if (!corresponds(projected)) {
            continue;
        }
        // Specialization can rebuild the open tree. The declaration remains
        // the same while the tree's stamp changes on each application.
        const first = groups.insert(key.declaration().position, 0, i);
        result.replace(i, (first ?? i) + 1);
    }
    return move(result);
}

// No work < physical storage < total end < fallible end. Each declaration in a group has
// exactly one maximum, including when opposite arguments need an end.
class Duties {
    private positions: PairIndex;
    private levels: Uint32Vector;

    constructor() {
        this.positions = new PairIndex();
        this.levels = new Uint32Vector(0xffff_ffff);
    }

    include(this: mut<Duties>, group: uint32, key: uint32, value: uint32): void {
        const at = this.levels.count();
        const prior = this.positions.insert(group, key, at);
        if (prior === null) {
            this.levels.append(value);
        } else if (this.levels.at(prior) < value) {
            this.levels.replace(prior, value);
        }
    }

    at(group: uint32, key: uint32): uint32 {
        const index = this.positions.lookup(group, key);
        return index === null ? 0 : this.levels.at(index);
    }
}

// A path belongs to an application or to the representative of its form.
// Both spaces use the same numbers and separate tables of facts.
function pathId(paths: mut<PairIndex>, owner: uint32, path: uint32): uint32 {
    const next = paths.count();
    return paths.insert(owner, path, next) ?? next;
}

// Intern only the location within a template. Each table of duties also
// keys by the form or application and the path of this body within it.
class Operations {
    private statements: PairIndex;
    private expressions: PairIndex;
    private positions: PairIndex;

    constructor() {
        this.statements = new PairIndex();
        this.expressions = new PairIndex();
        this.positions = new PairIndex();
    }

    private number(point: Point): uint32 | null {
        const node = point.node;
        return is<ExpressionRef>(node)
            ? this.expressions.lookup(node.position, point.phase)
            : this.statements.lookup(node.position, point.phase);
    }

    include(this: mut<Operations>, point: Point, ordinal: uint32): uint32 {
        const node = point.node;
        const next = this.statements.count() + this.expressions.count();
        const index = is<ExpressionRef>(node)
            ? this.expressions.insert(node.position, point.phase, next)
            : this.statements.insert(node.position, point.phase, next);
        const at = this.positions.count();
        return this.positions.insert(index ?? next, ordinal, at) ?? at;
    }

    lookup(point: Point, ordinal: uint32): uint32 | null {
        const index = this.number(point);
        return index === null ? null : this.positions.lookup(index, ordinal);
    }
}

class Failures {
    private calls: PairIndex;
    private ranges: PairIndex;

    constructor() {
        this.calls = new PairIndex();
        this.ranges = new PairIndex();
    }

    include(this: mut<Failures>, path: uint32, site: uint32, call: boolean, range: boolean): void {
        if (call) {
            this.calls.insert(path, site, 1);
        }
        if (range) {
            this.ranges.insert(path, site, 1);
        }
    }

    covered(path: uint32, site: uint32, own: Failures, member: uint32): boolean {
        return (
            (this.calls.lookup(path, site) === null || own.calls.lookup(member, site) !== null) &&
            (this.ranges.lookup(path, site) === null || own.ranges.lookup(member, site) !== null)
        );
    }

    mark(path: uint32, site: uint32, operation: uint32, joined: mut<PairIndex>): void {
        if (this.calls.lookup(path, site) !== null) {
            joined.insert(operation, 1, 1);
        }
        if (this.ranges.lookup(path, site) !== null) {
            joined.insert(operation, 2, 1);
        }
    }
}

// An exact prefix in the same order, with no discarded fork or inserted conversion.
// A folded number has to be opened even when every current application folded it alike.
function recordTerms(types: Types, terms: mut<IdList<TypeRow>>, owner: TypeId | null, actuals: TypeRange): void {
    if (owner !== null && types.open(owner)) {
        terms.append(owner);
    }
    for (let j: uint32 = 0; j < actuals.count; j += 1) {
        const type = types.argument(actuals, j);
        if (types.open(type)) {
            terms.append(type);
        }
    }
}

// The proof sees T in is<T>(x) and N in comptime(N === 0) even if every selected answer is equal.
function inputs(proof: Proof, types: Types, start: EvaluationTarget): IdList<TypeRow> {
    let terms = new IdList<TypeRow>();
    let seen = new PairIndex();
    let pending = createList<EvaluationTarget>();
    appendRow(pending, start);
    for (let k: uint32 = 0; k < rowCount(pending); k += 1) {
        const request = rowAt(pending, k);
        if (request.made || seen.insert(request.fragment.position, 0, 0) !== null) {
            continue;
        }
        const refs: borrow<References> = proof.operand(request.fragment).whole.references;
        for (let i: uint32 = 0; i < refs.types.count(); i += 1) {
            const type = refs.types.at(i);
            if (types.open(type)) {
                terms.append(type);
            }
        }
        for (let i: uint32 = 0; i < refs.asked.count(); i += 1) {
            const type = refs.asked.at(i);
            if (types.open(type)) {
                terms.append(type);
            }
        }
        for (let i: uint32 = 0; i < rowCount(refs.calls); i += 1) {
            const target = rowAt(refs.calls, i).target;
            const key = is<Id<InstanceKey>>(target)
                ? proof.shared.applications.at(target)
                : proof.shared.externals.at(target);
            recordTerms(types, terms, key.owner, key.actuals);
        }
        for (let i: uint32 = 0; i < rowCount(refs.requirements); i += 1) {
            const target = rowAt(refs.requirements, i).target;
            recordTerms(types, terms, target.owner, target.actuals);
        }
        for (let i: uint32 = 0; i < rowCount(refs.evaluations); i += 1) {
            appendRow(pending, rowAt(refs.evaluations, i));
        }
    }
    return move(terms);
}

function intact(body: Body, open: TemplateTypes, whole: Body): boolean {
    if (
        rowCount(open.choices) !== 0 ||
        rowCount(open.calculations) !== 0 ||
        rowCount(open.identities) !== 0 ||
        body.operationCount() !== whole.operationCount() ||
        open.slots.count() !== whole.rows.slots.count() ||
        open.expressions.count() !== rowCount(whole.structure().expressions) ||
        open.bindingCount !== rowCount(whole.structure().bindings) ||
        open.statementCount !== rowCount(whole.structure().statements)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < body.operationCount(); i += 1) {
        const id = new Id<OperationRow>(i);
        const actual = body.sourcePhase(body.structure().link(id).point);
        const expected = whole.structure().link(id).point;
        const operation = whole.row(id).operation;
        const selected = body.row(id).operation;
        // A closed task keeps the operation, but has already transferred its result.
        if (is<Background>(operation) && operation.mixed) {
            return false;
        }
        // Normalization replaces the subject and narrows the matching arms
        // even when a test still has two reachable outcomes.
        if (is<Test>(operation)) {
            if (
                !is<Test>(selected) ||
                !operation.view.same(selected.view) ||
                operation.predicate !== null ||
                operation.arms.count !== selected.arms.count
            ) {
                return false;
            }
            for (let j: uint32 = 0; j < operation.arms.count; j += 1) {
                if (!whole.rows.pool.at(operation.arms, j).same(body.rows.pool.at(selected.arms, j))) {
                    return false;
                }
            }
        }
        if (is<Call>(operation) && is<MachineTarget>(operation.target)) {
            if (
                !is<Call>(selected) ||
                !is<MachineTarget>(selected.target) ||
                !operation.target.type.same(selected.target.type)
            ) {
                return false;
            }
        }
        if (
            actual.conversion ||
            !samePoint(actual.point, expected) ||
            body.structure().link(id).position !== whole.structure().link(id).position ||
            is<Write>(operation) !== is<Write>(selected) ||
            (is<Call>(operation) && !is<Call>(selected))
        ) {
            return false;
        }
    }
    return true;
}

// Verification reads the sealed proof's constants. Only the named values
// of verified joined forms cross to publication, never a proof-local id.
function publishLiteral(
    rows: mut<ProgramRows>,
    shared: Shared,
    types: Types,
    demand: Demand,
    id: ConstantId,
): ConstantId | SymbolicValue {
    const value = shared.constants.at(id);
    if (is<StaticConstant>(value)) {
        if (types.open(value.term)) {
            return value;
        }
        const closed = types.staticValue(value.term);
        return is<string>(closed)
            ? rows.constants.add(new TextConstant(value.type, closed))
            : rows.constants.add(new ScalarConstant(value.type, closed));
    }
    if (is<TypeKeyConstant>(value)) {
        if (types.open(value.subject)) {
            return value;
        }
        return rows.constants.add(new ScalarConstant(value.type, Scalar.typeKey(value.subject.position)));
    }
    if (is<CallableConstant>(value)) {
        const target = value.target;
        if (is<Id<ExternalKey>>(target)) {
            const key = shared.externals.at(target);
            const external = demand.externals.find(key);
            if (external === null || types.open(value.type)) {
                return key;
            }
            return rows.constants.add(new CallableConstant(value.type, external));
        }
        const key = shared.applications.at(target);
        const method = demand.instance(key);
        if (method === null || types.open(value.type)) {
            return key;
        }
        return rows.constants.add(new CallableConstant(value.type, method));
    }
    if (is<ScalarConstant | TextConstant | AbsentConstant>(value)) {
        return rows.constants.add(value);
    }
    if (is<AggregateConstant | FilledConstant>(value)) {
        throw new Error("An aggregate is not a source literal");
    }
    return value;
}

export class Forms {
    private readonly roots: Uint32Vector;
    private readonly completed: Uint32Vector;
    private readonly paths: PairIndex;
    private readonly maximum: Duties;
    private readonly failures: Failures;
    private readonly replacements: Duties;
    private readonly operations: Operations;

    constructor(
        pending: Pending,
        facts: Facts,
        effects: Effects,
        constants: Arena<Constant>,
        proof: Proof,
        symbolic: Demand,
        proofOf: mut<PairIndex>,
    ) {
        if (facts.demand.symbolic || !symbolic.symbolic || facts.demand.early) {
            throw new Error("The open and closed tables of a form must be distinct");
        }
        const groups = partition(pending, facts);
        let roots = new Uint32Vector(groups.count());
        let candidates = zeros(groups.count());
        let paths = new PairIndex();
        let initial = new PairIndex();
        let maximum = new Duties();
        let operations = new Operations();
        let replacements = new Duties();
        let prior = new Duties();
        let failures = new Failures();
        let own = new Failures();
        for (let i: uint32 = 0; i < pending.published; i += 1) {
            const name = groups.at(i);
            if (name === 0) {
                continue;
            }
            if (name === i + 1) {
                roots.append(i);
            }
            const projected = rowAt(pending.groups, i);
            if (projected === null) {
                throw new Error("A form requires a pending application");
            }
            const definition = proof.template(facts.demand.at(i));
            let exact = !definition.staticOperands && rowCount(projected.bodies) === definition.whole.count();
            for (let b: uint32 = 0; b < rowCount(projected.bodies); b += 1) {
                const body = rowAt(projected.bodies, b);
                const open: borrow<TemplateTypes | null> = body.rows.template;
                if (open === null || open.path >= definition.whole.count()) {
                    throw new Error("Missing template path in a shared form");
                }
                exact = exact && open.path === b && intact(body, open, definition.whole.body(open.path));
                const member = pathId(paths, i, open.path);
                const family = pathId(paths, name - 1, open.path);
                const id: BodyId = b === 0 ? new Id<InstanceKey>(i) : new Id<ClosureKey>(pending.firsts.at(i) + b - 1);
                const evidence = new BodyEvidence(constants, facts.demand, facts.headers, id);
                const course = new Course(body, effects, evidence, askRight);
                for (let j: uint32 = 0; j < body.operationCount(); j += 1) {
                    const at = new Id<OperationRow>(j);
                    const op = body.row(at).operation;
                    if (!is<Call | Write>(op)) {
                        continue;
                    }
                    const link = body.structure().link(at);
                    const source = body.sourcePhase(link.point);
                    if (source.conversion) {
                        continue;
                    }
                    const site = operations.include(source.point, link.position);
                    if (is<Write>(op)) {
                        const type = body.place(op.place).type;
                        const value = level(course, type, op.view);
                        replacements.include(family, site, value);
                        prior.include(member, site, value);
                    } else {
                        const call = outcomeOf(course, op).fails;
                        const element = releasedElement(facts.headers.types(), op.target);
                        const range = element !== null && releaseFails(course, element);
                        failures.include(family, site, call, range);
                        own.include(member, site, call, range);
                    }
                }
                for (let j: uint32 = 0; j < open.slots.count(); j += 1) {
                    const slot = body.slot(new Id<Slot>(j));
                    if (!slot.content.owned() || !facts.headers.types().open(open.slots.at(j))) {
                        continue;
                    }
                    const value = level(course, slot.type, null);
                    const site = open.sourceSlot(j);
                    initial.insert(member, site, value);
                    maximum.include(family, site, value);
                }
            }
            if (exact) {
                candidates.replace(i, 1);
            }
        }
        // The maxima must be final before any application can be reused.
        let completed = zeros(groups.count());
        for (let i: uint32 = 0; i < groups.count(); i += 1) {
            if (candidates.at(i) === 0) {
                continue;
            }
            const first = groups.at(i) - 1;
            const projected = rowAt(pending.groups, i);
            if (projected === null || completed.at(first) !== 0) {
                continue;
            }
            let equal = true;
            for (let b: uint32 = 0; equal && b < rowCount(projected.bodies); b += 1) {
                const body = rowAt(projected.bodies, b);
                const open: borrow<TemplateTypes | null> = body.rows.template;
                const member = paths.lookup(i, b);
                const family = paths.lookup(first, b);
                if (open === null || family === null || member === null) {
                    throw new Error("Missing application path in complete form");
                }
                for (let j: uint32 = 0; equal && j < open.slots.count(); j += 1) {
                    const site = open.sourceSlot(j);
                    equal = maximum.at(family, site) === (initial.lookup(member, site) ?? 0);
                }
                for (let j: uint32 = 0; equal && j < body.operationCount(); j += 1) {
                    const id = new Id<OperationRow>(j);
                    const op = body.row(id).operation;
                    if (!is<Call | Write>(op)) {
                        continue;
                    }
                    const link = body.structure().link(id);
                    const source = body.sourcePhase(link.point);
                    const site = operations.lookup(source.point, link.position);
                    equal =
                        !source.conversion &&
                        site !== null &&
                        (is<Write>(op)
                            ? replacements.at(family, site) === prior.at(member, site)
                            : failures.covered(family, site, own, member));
                }
            }
            if (equal) {
                completed.replace(first, i + 1);
            }
        }
        for (let i: uint32 = 0; i < groups.count(); i += 1) {
            const name = groups.at(i);
            if (name === 0) {
                continue;
            }
            const chosen = completed.at(name - 1);
            const owner = chosen === 0 ? name - 1 : chosen - 1;
            proofOf.insert(i, 0, owner);
            const projected = rowAt(pending.groups, i);
            if (projected !== null) {
                for (let b: uint32 = 1; b < rowCount(projected.bodies); b += 1) {
                    const open: borrow<TemplateTypes | null> = rowAt(projected.bodies, b).rows.template;
                    if (open === null) {
                        throw new Error("No source path for a proof member");
                    }
                    proofOf.insert(i, open.path, pending.firsts.at(i) + b - 1);
                }
            }
        }
        this.roots = move(roots);
        this.paths = move(paths);
        this.maximum = move(maximum);
        this.operations = move(operations);
        this.replacements = move(replacements);
        this.failures = move(failures);
        this.completed = move(completed);
    }

    count(): uint32 {
        return this.roots.count();
    }

    complete(form: uint32): uint32 | null {
        const chosen = this.completed.at(this.roots.at(form));
        return chosen === 0 ? null : chosen - 1;
    }

    private marks(first: uint32, source: Body, open: TemplateTypes): PairIndex {
        const family = this.paths.lookup(first, open.path);
        let joined = new PairIndex();
        if (family !== null) {
            for (let i: uint32 = 0; i < open.slots.count(); i += 1) {
                const need = this.maximum.at(family, open.sourceSlot(i));
                if (need !== 0) {
                    joined.insert(i, 0, need);
                }
            }
            let places = new PairIndex();
            for (let i: uint32 = 0; i < source.operationCount(); i += 1) {
                const id = new Id<OperationRow>(i);
                const op = source.row(id).operation;
                if (!is<Call | Write>(op)) {
                    continue;
                }
                const link = source.structure().link(id);
                const site = this.operations.lookup(link.point, link.position);
                if (site === null) {
                    continue;
                }
                if (is<Write>(op)) {
                    const duty = this.replacements.at(family, site);
                    if (duty !== 0) {
                        // Release lists intern repeated writes to the same place.
                        const previous = places.insert(op.place.position, 0, joined.count());
                        if (previous === null) {
                            joined.insert(op.place.position, 3, duty);
                        } else if (joined.valueAt(previous) < duty) {
                            joined.replaceAt(previous, duty);
                        }
                    }
                } else {
                    this.failures.mark(family, site, i, joined);
                }
            }
        }
        return move(joined);
    }

    joined(closed: Facts, proof: Proof, symbolic: Demand, form: uint32, stamps: mut<BodyStamps>): Group | null {
        if (this.complete(form) !== null) {
            return null;
        }
        const first = this.roots.at(form);
        const declaration = closed.demand.at(first);
        const template = proof.template(declaration);
        const root = proof.root(declaration);
        const part: borrow<Part> = template.whole;
        let bodies = createList<Body>();
        for (let path: uint32 = 0; path < part.count(); path += 1) {
            const code = part.code(path);
            const types = closed.headers.types();
            let open = origins(proof.shared, code, code.body, path, closed.headers);
            if (rowCount(part.references.evaluations) !== 0) {
                const expressions: borrow<List<ExpressionRow>> = code.body.structure().expressions;
                for (let j: uint32 = 0; j < rowCount(expressions); j += 1) {
                    const op: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = rowAt(
                        expressions,
                        j,
                    ).kind;
                    if (is<InvocationNode<Child, Target>>(op)) {
                        const target = op.target;
                        if (is<EvaluationTarget>(target) && !target.made) {
                            appendRow(open.evaluations, new EvaluationInputs(j, inputs(proof, types, target)));
                        }
                    }
                }
            }
            if (path === 0) {
                const result = types.resultType(symbolic.header(root.position).signature);
                open.signature = types.kind(result).same(kindVoid) ? null : result;
            }
            let body = chosenForm(code.body, stamps);
            body.rows.joined = this.marks(first, body, open);
            body.rows.template = move(open);
            appendRow(bodies, move(body));
        }
        let projected = new Projected(move(bodies), null, 0);
        projected.arrows = null;
        return new Group(root, template.range.closures, move(projected));
    }

    verify(
        closed: Facts,
        proof: Proof,
        symbolic: Demand,
        stamps: mut<BodyStamps>,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        const facts = new Facts(closed.headers, symbolic);
        const groups = new Groups(facts, proof.effects());
        const before = reports.findingCount();
        let obligations = new Demands();
        let workers = new Threads();
        for (let f: uint32 = 0; f < this.count(); f += 1) {
            if (this.complete(f) !== null) {
                continue;
            }
            const form = this.joined(closed, proof, symbolic, f, stamps);
            if (form === null) {
                return false;
            }
            let verified = groups.check(move(form), proof.shared.constants, obligations, workers, reports);
            if (verified === null || reports.findingCount() !== before) {
                return false;
            }
            const first = this.roots.at(f);
            const templateBody = proof.template(closed.demand.at(first));
            const constants: borrow<IdList<Constant>> = templateBody.whole.references.constants;
            for (let i: uint32 = 0; i < constants.count(); i += 1) {
                const literal = constants.at(i);
                const value = publishLiteral(rows, proof.shared, closed.headers.types(), closed.demand, literal);
                rows.bindLiteral(literal, value);
            }
            while (verified.count() !== 0) {
                const checked = verified.take();
                const template: borrow<TemplateTypes | null> = checked.body.rows.template;
                if (template === null) {
                    throw new Error("Missing correspondence for a joined proof");
                }
                const path = template.path;
                const index = rows.written.add(move(checked));
                if (rows.writtenAt.insert(first, path, index.position) !== null) {
                    throw new Error("Duplicate proof for a written body");
                }
            }
        }
        if (!obligations.solve(reports) || !workers.solve(reports)) {
            return false;
        }
        return true;
    }
}
