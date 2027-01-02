import { surelyTrue, surelyFalse } from "../../instances/question.js";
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
import { ExpressionRef } from "../../core/bodies/structure.js";
import { Call } from "../../core/operations/call.js";
import type { OperationRow } from "../../core/operations/operation.js";
import type { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body, TemplateTypes } from "../../core/bodies/body.js";
import type { BodyStamps } from "../../core/bodies/structure.js";
import type { Constant } from "../../core/storage/constant.js";
import { type BodyId, ClosureKey, InstanceKey, RequirementKey } from "../../core/storage/key.js";
import type { Slot } from "../../core/storage/slot.js";
import { chosenForm } from "../../instances/tidy.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, rowAt, rowCount } from "../../platform/list.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Effects } from "../../verify/effects/effects.js";
import { dutyRelease } from "../../verify/state/evidence.js";
import { Facts, Group, type Pending, Projected } from "../applications/pending.js";
import { BodyEvidence } from "../applications/sites.js";

function level(evidence: BodyEvidence, effects: Effects, type: TypeId): uint32 {
    if (!evidence.duty(type).same(dutyRelease)) {
        return 0;
    }
    if (evidence.unreliable(type)) {
        return 2;
    }
    const hooks = evidence.hooks(type);
    for (let i: uint32 = 0; i < hooks.count(); i += 1) {
        if (effects.fails(hooks.at(i))) {
            return 2;
        }
    }
    return 1;
}

// A quotation, prepared view or retargeted call can withhold correspondence on any body.
function choices(projected: Projected, paths: mut<PairIndex>, start: uint32): uint32 | null {
    let path = start;
    // Operation numbers are local to a body. Record the template path for each decision,
    // so that a retained arrow without a decision adds nothing to the key.
    for (let b: uint32 = 0; b < rowCount(projected.bodies); b += 1) {
        const open: borrow<TemplateTypes | null> = rowAt(projected.bodies, b).rows.template;
        if (open === null) {
            return null;
        }
        for (let j: uint32 = 0; j < rowCount(open.choices); j += 1) {
            const decision = rowAt(open.choices, j);
            if (decision.subject === null) {
                continue;
            }
            const body = paths.count() + 1;
            path = paths.insert(path, open.path, body) ?? body;
            const next = paths.count() + 1;
            path = paths.insert(path, decision.source, next) ?? next;
            const answer = paths.count() + 1;
            path = paths.insert(path, decision.yes ? 1 : 0, answer) ?? answer;
        }
    }
    return path;
}

// At this point the checker still owns the evidence and bodies. Partition the
// published applications by the template and its retained choices before
// collecting any obligation. A target may subsequently ask for a subset.
function partition(pending: Pending, facts: Facts): Uint32Vector {
    let paths = new PairIndex();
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
        const decisions = choices(projected, paths, 0);
        if (decisions === null) {
            continue;
        }
        // Specialization can rebuild the open tree. The declaration remains
        // the same while the tree's stamp changes on each application.
        const first = groups.insert(key.declaration().position, decisions, i);
        result.replace(i, (first ?? i) + 1);
    }
    return move(result);
}

// No work < total end < fallible end. Each declaration in a group has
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

function required(body: Body, open: TemplateTypes, position: uint32): uint32 | null {
    const id = new Id<OperationRow>(position);
    const node = body.structure().link(id).point.node;
    if (
        !is<ExpressionRef>(node) ||
        node.position >= rowCount(open.calls) ||
        !is<RequirementKey>(rowAt(open.calls, node.position))
    ) {
        return null;
    }
    return open.sourceExpression(node.position);
}

// An exact prefix in the same order, with no discarded fork or inserted conversion.
// A folded number has to be opened even when every current application folded it alike.
function intact(body: Body, open: TemplateTypes, whole: Body): boolean {
    if (
        rowCount(open.choices) !== 0 ||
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
        if (
            actual.conversion ||
            actual.point.phase !== expected.phase ||
            actual.point.node.position !== expected.node.position ||
            is<ExpressionRef>(actual.point.node) !== is<ExpressionRef>(expected.node)
        ) {
            return false;
        }
    }
    return true;
}

export class Forms {
    private readonly pending: borrow<Pending, pending>;
    private readonly facts: borrow<Facts, facts>;
    private readonly proof: borrow<Proof, proof>;
    private readonly symbolic: borrow<Demand, symbolic>;
    private readonly groups: Uint32Vector;
    private readonly roots: Uint32Vector;
    private readonly completed: Uint32Vector;
    private readonly paths: PairIndex;
    private readonly maximum: Duties;
    private readonly failures: PairIndex;

    constructor(
        pending: Pending,
        facts: Facts,
        effects: Effects,
        constants: Arena<Constant>,
        proof: Proof,
        symbolic: Demand,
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
        let failures = new PairIndex();
        let own = new PairIndex();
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
            let exact = rowCount(projected.bodies) === definition.whole.count();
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
                    const op = body.row(new Id<OperationRow>(j)).operation;
                    if (!is<Call>(op)) {
                        continue;
                    }
                    const expression = required(body, open, j);
                    if (expression !== null && outcomeOf(course, op).fails) {
                        failures.insert(family, expression, 1);
                        own.insert(member, expression, 1);
                    }
                }
                for (let j: uint32 = 0; j < open.slots.count(); j += 1) {
                    const slot = body.slot(new Id<Slot>(j));
                    if (!slot.content.owned() || !facts.headers.types().open(open.slots.at(j))) {
                        continue;
                    }
                    const value = level(evidence, effects, slot.type);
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
                for (let j: uint32 = 0; equal && j < rowCount(open.calls); j += 1) {
                    if (is<RequirementKey>(rowAt(open.calls, j))) {
                        const site = open.sourceExpression(j);
                        equal = failures.lookup(family, site) === null || own.lookup(member, site) !== null;
                    }
                }
            }
            if (equal) {
                completed.replace(first, i + 1);
            }
        }
        this.pending = pending;
        this.facts = facts;
        this.proof = proof;
        this.symbolic = symbolic;
        this.groups = move(groups);
        this.roots = move(roots);
        this.paths = move(paths);
        this.maximum = move(maximum);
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
            for (let i: uint32 = 0; i < source.operationCount(); i += 1) {
                const op = source.row(new Id<OperationRow>(i)).operation;
                if (!is<Call>(op)) {
                    continue;
                }
                const expression = required(source, open, i);
                if (expression !== null && this.failures.lookup(family, expression) !== null) {
                    joined.insert(i, 1, 1);
                }
            }
        }
        return move(joined);
    }

    joined(form: uint32, stamps: mut<BodyStamps>, reports: mut<Reports>): Group | null {
        if (this.complete(form) !== null) {
            return null;
        }
        const first = this.roots.at(form);
        const declaration = this.facts.demand.at(first);
        const template = this.proof.template(declaration);
        const root = this.proof.root(declaration);
        const member = rowAt(this.pending.groups, first);
        if (member === null) {
            throw new Error("Missing form member");
        }
        let choices = new PairIndex();
        for (let b: uint32 = 0; b < rowCount(member.bodies); b += 1) {
            const open: borrow<TemplateTypes | null> = rowAt(member.bodies, b).rows.template;
            if (open === null) {
                throw new Error("No source for a checked choice");
            }
            const whole = template.whole.body(open.path);
            for (let j: uint32 = 0; j < rowCount(open.choices); j += 1) {
                const choice = rowAt(open.choices, j);
                if (choice.subject !== null) {
                    choices.insert(whole.rows.owner.serial, choice.source, choice.yes ? surelyTrue : surelyFalse);
                }
            }
        }
        const part = template.replay(choices, this.proof.shared.constants, reports, stamps);
        if (part === null) {
            return null;
        }
        let bodies = createList<Body>();
        let arrows = new Uint32Vector(part.count());
        let path: uint32 = 0;
        for (let b: uint32 = 0; b < part.count(); b += 1) {
            if (b !== 0) {
                const arrow = part.closures.at(b - 1);
                while (path < template.whole.closures.count() && !template.whole.closures.at(path).same(arrow)) {
                    path += 1;
                }
                if (path >= template.whole.closures.count()) {
                    throw new Error("Missing arrow in the whole proof");
                }
                arrows.append(arrow.position);
                path += 1;
            }
            const code = part.code(b);
            const types = this.facts.headers.types();
            let open = origins(this.proof.shared, code, template.whole.body(path), path, null, this.symbolic, types);
            if (b === 0) {
                const result = types.resultType(this.symbolic.header(root.position).signature);
                open.signature = types.kind(result).same(kindVoid) ? null : result;
            }
            let body = chosenForm(code.body, stamps);
            body.rows.joined = this.marks(first, body, open);
            body.rows.template = move(open);
            appendRow(bodies, move(body));
        }
        let projected = new Projected(move(bodies), null, 0);
        projected.arrows = move(arrows);
        return new Group(root, template.range.closures, move(projected));
    }

    verify(stamps: mut<BodyStamps>, rows: mut<ProgramRows>, reports: mut<Reports>): boolean {
        const facts = new Facts(this.facts.headers, this.symbolic);
        const groups = new Groups(facts, this.proof.effects());
        const before = reports.findingCount();
        let obligations = new Demands();
        let workers = new Threads();
        for (let f: uint32 = 0; f < this.count(); f += 1) {
            if (this.complete(f) !== null) {
                continue;
            }
            const form = this.joined(f, stamps, reports);
            if (form === null) {
                return false;
            }
            let verified = groups.check(move(form), this.proof.shared.constants, obligations, workers, reports);
            if (verified === null || reports.findingCount() !== before) {
                return false;
            }
            const first = this.roots.at(f);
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
        for (let i: uint32 = 0; i < this.groups.count(); i += 1) {
            const name = this.groups.at(i);
            if (name === 0) {
                continue;
            }
            const chosen = this.completed.at(name - 1);
            const owner = chosen === 0 ? name - 1 : chosen - 1;
            rows.proofOf.insert(i, 0, owner);
            const projected = rowAt(this.pending.groups, i);
            if (projected !== null) {
                for (let b: uint32 = 1; b < rowCount(projected.bodies); b += 1) {
                    const open: borrow<TemplateTypes | null> = rowAt(projected.bodies, b).rows.template;
                    if (open === null) {
                        throw new Error("No source path for a proof member");
                    }
                    rows.proofOf.insert(i, open.path, this.pending.firsts.at(i) + b - 1);
                }
            }
        }
        return true;
    }
}
