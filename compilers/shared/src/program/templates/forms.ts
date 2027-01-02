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
import { InstanceKey, RequirementKey } from "../../core/storage/key.js";
import type { Slot } from "../../core/storage/slot.js";
import { chosenForm } from "../../instances/tidy.js";
import { type borrow, is, move, type mut, type uint32 } from "../../platform/core.js";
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

export class Forms {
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
            const body = rowAt(projected.bodies, 0);
            const open: borrow<TemplateTypes | null> = body.rows.template;
            if (open === null) {
                continue;
            }
            const tree = body.structure();
            for (let j: uint32 = 0; j < body.operationCount(); j += 1) {
                const id = new Id<OperationRow>(j);
                const op = body.row(id).operation;
                if (!is<Call>(op) || !is<Id<InstanceKey>>(op.target)) {
                    continue;
                }
                const node = tree.link(id).point.node;
                if (
                    is<ExpressionRef>(node) &&
                    node.position < rowCount(open.calls) &&
                    is<RequirementKey>(rowAt(open.calls, node.position)) &&
                    effects.fails(op.target)
                ) {
                    failures.insert(name, node.position, 1);
                    own.insert(i, node.position, 1);
                }
            }
            const evidence = new BodyEvidence(constants, facts.demand, facts.headers, new Id<InstanceKey>(i));
            for (let j: uint32 = 0; j < open.slots.count(); j += 1) {
                const declared = open.slots.at(j);
                const slot = body.slot(new Id<Slot>(j));
                if (!slot.content.owned() || !facts.headers.types().open(declared)) {
                    continue;
                }
                const value = level(evidence, effects, slot.type);
                if (value !== 0) {
                    initial.insert(i, declared.position, value);
                    maximum.include(name, declared.position, value);
                }
            }
        }
        this.groups = move(groups);
        this.initial = move(initial);
        this.maximum = move(maximum);
        this.failures = move(failures);
        this.own = move(own);
    }

    additional(group: Group, stamps: mut<BodyStamps>): Group | null {
        const at = group.instance.position;
        const name = this.groups.at(at);
        if (name === 0) {
            return null;
        }
        const source = rowAt(group.projected.bodies, 0);
        const open: borrow<TemplateTypes | null> = source.rows.template;
        if (open === null) {
            return null;
        }
        let joined = new PairIndex();
        for (let i: uint32 = 0; i < open.slots.count(); i += 1) {
            const key = open.slots.at(i).position;
            const need = this.maximum.at(name, key);
            if (need > (this.initial.lookup(at, key) ?? 0)) {
                joined.insert(key, 0, need);
            }
        }
        if (this.failures.count() !== 0) {
            const tree = source.structure();
            for (let i: uint32 = 0; i < source.operationCount(); i += 1) {
                const id = new Id<OperationRow>(i);
                const op = source.row(id).operation;
                if (!is<Call>(op) || !is<Id<InstanceKey>>(op.target)) {
                    continue;
                }
                const node = tree.link(id).point.node;
                if (
                    is<ExpressionRef>(node) &&
                    node.position < rowCount(open.calls) &&
                    this.failures.lookup(name, node.position) !== null &&
                    this.own.lookup(at, node.position) === null
                ) {
                    joined.insert(i, 1, 1);
                }
            }
        }
        if (joined.count() === 0) {
            return null;
        }
        let body = chosenForm(source, stamps);
        body.rows.joined = move(joined);
        let bodies = createList<Body>();
        appendRow(bodies, move(body));
        return new Group(group.instance, group.first, new Projected(move(bodies), null));
    }
}
