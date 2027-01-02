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
import { ConstructorType, StaticValue, type TypeId } from "../../types/rows/type-rows.js";
import type { Effects } from "../../verify/effects/effects.js";
import { dutyRelease } from "../../verify/state/evidence.js";
import { type Facts, Group, type Pending, Projected } from "../applications/pending.js";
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
        let path: uint32 = 0;
        const key = facts.demand.key(i);
        if (key.made()) {
            continue;
        }
        const actuals = key.actuals;
        for (let j: uint32 = 0; j < actuals.count; j += 1) {
            const type = facts.headers.types().argument(actuals, j);
            const shape = facts.headers.types().at(type).shape;
            if (is<StaticValue>(shape) || is<ConstructorType>(shape)) {
                const next = paths.count() + 1;
                path = paths.insert(path, type.position + 1, next) ?? next;
            }
        }
        const branch = paths.count() + 1;
        path = paths.insert(path, 0, branch) ?? branch;
        const decisions = choices(projected, paths, path);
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

export class Forms {
    private readonly paths: PairIndex;
    private readonly groups: Uint32Vector;
    private readonly initial: PairIndex;
    private readonly maximum: Duties;
    private readonly failures: PairIndex;
    private readonly own: PairIndex;

    constructor(pending: Pending, facts: Facts, effects: Effects, constants: Arena<Constant>) {
        const groups = facts.demand.early ? zeros(pending.published) : partition(pending, facts);
        let shared = zeros(groups.count());
        for (let i: uint32 = 0; i < groups.count(); i += 1) {
            const name = groups.at(i);
            if (name !== 0 && name !== i + 1) {
                shared.replace(name - 1, 1);
            }
        }
        let paths = new PairIndex();
        let initial = new PairIndex();
        let maximum = new Duties();
        let failures = new PairIndex();
        let own = new PairIndex();
        for (let i: uint32 = 0; i < pending.published; i += 1) {
            const name = groups.at(i);
            if (name === 0 || shared.at(name - 1) === 0) {
                continue;
            }
            const projected = rowAt(pending.groups, i);
            if (projected === null) {
                continue;
            }
            for (let b: uint32 = 0; b < rowCount(projected.bodies); b += 1) {
                const body = rowAt(projected.bodies, b);
                const open: borrow<TemplateTypes | null> = body.rows.template;
                if (open === null) {
                    throw new Error("Missing template path in a shared form");
                }
                const member = pathId(paths, i, open.path);
                const family = pathId(paths, name - 1, open.path);
                for (let j: uint32 = 0; j < body.operationCount(); j += 1) {
                    const op = body.row(new Id<OperationRow>(j)).operation;
                    if (!is<Call>(op) || !is<Id<InstanceKey>>(op.target) || !effects.fails(op.target)) {
                        continue;
                    }
                    const expression = required(body, open, j);
                    if (expression !== null) {
                        failures.insert(family, expression, 1);
                        own.insert(member, expression, 1);
                    }
                }
                const id: BodyId = b === 0 ? new Id<InstanceKey>(i) : new Id<ClosureKey>(pending.firsts.at(i) + b - 1);
                const evidence = new BodyEvidence(constants, facts.demand, facts.headers, id);
                for (let j: uint32 = 0; j < open.slots.count(); j += 1) {
                    const slot = body.slot(new Id<Slot>(j));
                    if (!slot.content.owned() || !facts.headers.types().open(open.slots.at(j))) {
                        continue;
                    }
                    const value = level(evidence, effects, slot.type);
                    if (value !== 0) {
                        const site = open.sourceSlot(j);
                        initial.insert(member, site, value);
                        maximum.include(family, site, value);
                    }
                }
            }
        }
        this.paths = move(paths);
        this.groups = move(groups);
        this.initial = move(initial);
        this.maximum = move(maximum);
        this.failures = move(failures);
        this.own = move(own);
    }

    private marks(at: uint32, name: uint32, source: Body): PairIndex | null {
        const open: borrow<TemplateTypes | null> = source.rows.template;
        if (open === null) {
            throw new Error("Missing template in a shared form");
        }
        const member = this.paths.lookup(at, open.path);
        const family = this.paths.lookup(name - 1, open.path);
        if (member === null || family === null) {
            return null;
        }
        let joined = new PairIndex();
        for (let i: uint32 = 0; i < open.slots.count(); i += 1) {
            const site = open.sourceSlot(i);
            const need = this.maximum.at(family, site);
            if (need > (this.initial.lookup(member, site) ?? 0)) {
                joined.insert(i, 0, need);
            }
        }
        if (this.failures.count() !== 0) {
            for (let i: uint32 = 0; i < source.operationCount(); i += 1) {
                const op = source.row(new Id<OperationRow>(i)).operation;
                if (!is<Call>(op) || !is<Id<InstanceKey>>(op.target)) {
                    continue;
                }
                const expression = required(source, open, i);
                if (
                    expression !== null &&
                    this.failures.lookup(family, expression) !== null &&
                    this.own.lookup(member, expression) === null
                ) {
                    joined.insert(i, 1, 1);
                }
            }
        }
        if (joined.count() === 0) {
            return null;
        }
        return move(joined);
    }

    additional(group: Group, stamps: mut<BodyStamps>): Group | null {
        const at = group.instance.position;
        const name = this.groups.at(at);
        if (name === 0 || this.paths.lookup(at, 0) === null) {
            return null;
        }
        let bodies = createList<Body>();
        for (let b: uint32 = 0; b < rowCount(group.projected.bodies); b += 1) {
            const source = rowAt(group.projected.bodies, b);
            const marks = this.marks(at, name, source);
            if (marks === null && rowCount(bodies) === 0) {
                continue;
            }
            // Verification numbers the arrows by their position in the group.
            // Keep the entire group in order, copying nothing until the first change.
            while (rowCount(bodies) < b) {
                const previous = rowAt(group.projected.bodies, rowCount(bodies));
                appendRow(bodies, chosenForm(previous, stamps));
            }
            let body = chosenForm(source, stamps);
            body.rows.joined = move(marks);
            appendRow(bodies, move(body));
        }
        if (rowCount(bodies) === 0) {
            return null;
        }
        return new Group(group.instance, group.first, new Projected(move(bodies), null, 0));
    }
}
