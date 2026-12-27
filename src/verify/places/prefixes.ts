import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import { filled, wholeSlot } from "../../core/bodies/fillers.js";
import { Inputs } from "../../core/bodies/inputs.js";
import { Occupied } from "../../core/bodies/release.js";
import { Arm, Direct, type Facts, Prefix, type PrefixSource } from "../../core/bodies/verified.js";
import { last } from "../../core/bodies/walk.js";
import { Possible, Replace } from "../../core/bodies/ways.js";
import { Join, Widen } from "../../core/operations/build.js";
import { BuiltInTarget, Call } from "../../core/operations/call.js";
import { Choose, Leave, Scope } from "../../core/operations/control.js";
import type { Operation, OperationId, OperationRow } from "../../core/operations/operation.js";
import { Borrow, Copy, Move, Write } from "../../core/operations/transfer.js";
import type { Block } from "../../core/storage/block.js";
import { roleImplicitCopy } from "../../core/storage/origin.js";
import type { Taken } from "../../core/storage/place.js";
import { Run } from "../../core/storage/run.js";
import { isTemporary, type Slot, type SlotId } from "../../core/storage/slot.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import { appends, builtAdd, builtAppend, builtPart } from "../../types/builtins/operations.js";

function input(body: Body, items: Run<Taken>, at: uint32): SlotId | null {
    if (at >= items.count) return null;
    const value = body.rows.taken.at(body.rows.pool.at(items, at));
    return is<Id<Slot>>(value) ? value : null;
}

function store(body: Body, block: Block): OperationId | null {
    let id = last(body, block);
    while (id !== null) {
        const op = body.row(id).operation;
        if (!is<Scope>(op)) return is<Write>(op) ? id : null;
        id = last(body, op.body);
    }
    return null;
}

function armSlot(body: Body, id: OperationId | null): SlotId | null {
    return id === null ? null : filled(body, body.row(id).operation);
}

function forwards(body: Body, op: Operation): SlotId | null {
    if (is<Join>(op)) return input(body, op.parts, 0);
    if (is<Widen>(op)) return is<Id<Slot>>(op.value) ? op.value : null;
    if (is<Write>(op)) return is<Id<Slot>>(op.value) ? op.value : null;
    return is<Move>(op) ? wholeSlot(body, op.place) : null;
}

function occupied(facts: Facts, write: OperationId): boolean {
    const starts = facts.operations.at(write).starts;
    let found = false;
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const start = facts.pool.at(starts, i);
        if (!is<Replace>(facts.starts.at(start).site) || !is<Possible>(facts.answers.at(start))) continue;
        const prior = facts.replaced.at(start);
        if (prior === null || !is<Occupied>(facts.replacements.at(prior))) return false;
        found = true;
    }
    return found;
}

// Construction dependencies point backwards. A choice has one supplying store
// per delivering arm. An append points at the preceding state of its own list.
class Links {
    private makers: Uint32Vector;
    private uses: Uint32Vector;
    private previous: Uint32Vector;
    private seen: Uint32Vector;
    private todo: IdList<OperationRow>;

    constructor(body: Body) {
        const count = body.rows.slots.count();
        this.makers = zeros(count);
        this.uses = zeros(count);
        this.previous = zeros(body.rows.operations.count());
        this.seen = zeros(body.rows.operations.count());
        this.todo = new IdList<OperationRow>();
        let inputs = new Inputs();
        for (let i: uint32 = 0; i < body.rows.operations.count(); i += 1) {
            const id = new Id<OperationRow>(i);
            const op = body.row(id).operation;
            inputs.read(body.rows, op);
            for (let j: uint32 = 0; j < inputs.count(); j += 1) {
                const slot = inputs.at(j).slot;
                const count = this.uses.at(slot.position);
                this.uses.replace(slot.position, count + 1);
            }
            const slot = filled(body, op);
            if (slot !== null) {
                const prior = this.makers.at(slot.position);
                this.makers.replace(slot.position, prior === 0 ? i + 1 : 0xffff_ffff);
            }
            if (is<Call>(op)) this.append(body, id, op);
        }
        for (let i: uint32 = 0; i < body.rows.operations.count(); i += 1) {
            const id = new Id<OperationRow>(i);
            const op = body.row(id).operation;
            if (is<Choose>(op)) this.choice(body, id, op);
        }
    }

    private source(slot: SlotId | null): OperationId | null {
        if (slot === null) return null;
        const maker = this.makers.at(slot.position);
        return maker === 0 || maker === 0xffff_ffff ? null : new Id<OperationRow>(maker - 1);
    }

    private choice(this: mut<Links>, body: Body, id: OperationId, op: Choose): void {
        const yes = armSlot(body, store(body, op.yes));
        const no = armSlot(body, store(body, op.no));
        if (yes !== null && no !== null && !yes.same(no)) return;
        const slot = yes ?? no;
        if (slot === null || !isTemporary(body.slot(slot))) return;
        if (yes === null || no === null) {
            const other = last(body, yes === null ? op.yes : op.no);
            if (other === null || !is<Leave>(body.row(other).operation)) return;
        }
        this.makers.replace(slot.position, id.position + 1);
    }

    private append(this: mut<Links>, body: Body, id: OperationId, call: Call): void {
        const target = call.target;
        if (!is<BuiltInTarget>(target) || (!appends(target.operation) && !target.operation.same(builtAdd))) return;
        const loan = this.source(input(body, call.inputs, 0));
        if (loan === null) return;
        const access = body.row(loan).operation;
        if (!is<Borrow>(access)) return;
        const list = wholeSlot(body, access.place);
        if (list === null || !isTemporary(body.slot(list))) return;
        const prior = this.source(list);
        if (prior === null) return;
        this.previous.replace(id.position, prior.position + 1);
        this.makers.replace(list.position, id.position + 1);
    }

    private direct(this: mut<Links>, facts: mut<Facts>, ids: mut<IdList<PrefixSource>>, id: OperationId | null): void {
        if (id === null) return;
        this.todo.append(id);
        ids.append(facts.sources.add(new Direct(id)));
    }

    private arm(this: mut<Links>, facts: mut<Facts>, ids: mut<IdList<PrefixSource>>, choice: OperationId,
        yes: boolean, id: OperationId | null): void {
        if (id === null) return;
        this.todo.append(id);
        ids.append(facts.sources.add(new Arm(choice, yes, id)));
    }

    private expand(this: mut<Links>, body: Body, facts: mut<Facts>, id: OperationId): Run<PrefixSource> {
        const op = body.row(id).operation;
        let ids = new IdList<PrefixSource>();
        if (is<Choose>(op)) {
            this.arm(facts, ids, id, true, store(body, op.yes));
            this.arm(facts, ids, id, false, store(body, op.no));
        } else if (is<Call>(op)) {
            const prior = this.previous.at(id.position);
            if (prior !== 0) this.direct(facts, ids, new Id<OperationRow>(prior - 1));
            const target = op.target;
            if (is<BuiltInTarget>(target) && (target.operation.same(builtAppend) || target.operation.same(builtPart))) {
                const arg: uint32 = target.operation.same(builtPart) ? 0 : 2;
                const source = this.source(input(body, op.inputs, arg));
                this.direct(facts, ids, source);
            }
        } else {
            const slot = forwards(body, op);
            const source = this.source(slot);
            if (slot !== null && isTemporary(body.slot(slot))) this.direct(facts, ids, source);
        }
        return facts.pool.run(ids);
    }

    private gives(body: Body, facts: Facts, id: OperationId, write: OperationId): boolean {
        const op = body.row(id).operation;
        if (!is<Copy>(op) || !body.row(id).origin.role.same(roleImplicitCopy)) return false;
        const dest = body.row(write).operation;
        if (!is<Write>(dest) || !occupied(facts, write)) return false;
        const root = wholeSlot(body, op.place);
        const end = wholeSlot(body, dest.place);
        if (root === null || end === null || !root.same(end) || !body.slot(root).content.owned()) return false;
        if (this.uses.at(op.result.position) !== 1 || id.position >= write.position) return false;
        for (let i = id.position + 1; i < write.position; i += 1) {
            const next = body.row(new Id<OperationRow>(i)).operation;
            if (!is<Join | Widen>(next)) return false;
        }
        return true;
    }

    link(this: mut<Links>, body: Body, facts: mut<Facts>, write: OperationId, value: Taken): Run<Prefix> {
        if (!is<Id<Slot>>(value) || !isTemporary(body.slot(value))) return new Run<Prefix>(0, 0);
        const source = this.source(value);
        if (source === null) return new Run<Prefix>(0, 0);
        this.todo.clear();
        this.todo.append(source);
        let found = false;
        let ids = new IdList<Prefix>();
        const start = facts.sources.count();
        for (let i: uint32 = 0; i < this.todo.count(); i += 1) {
            const id = this.todo.at(i);
            if (this.seen.at(id.position) === write.position + 1) continue;
            this.seen.replace(id.position, write.position + 1);
            const op = body.row(id).operation;
            if (is<Join>(op)) found = true;
            if (is<Call>(op)) {
                const target = op.target;
                if (is<BuiltInTarget>(target) && target.operation.same(builtAppend)) found = true;
            }
            const sources = this.expand(body, facts, id);
            const give = this.gives(body, facts, id, write);
            ids.append(facts.prefixes.add(new Prefix(id, sources, give)));
        }
        if (found) return facts.pool.run(ids);
        while (facts.sources.count() > start) facts.sources.pop();
        while (ids.count() !== 0) {
            ids.pop();
            facts.prefixes.pop();
        }
        return new Run<Prefix>(0, 0);
    }
}

export function fillPrefixes(body: Body, facts: mut<Facts>): void {
    let links = new Links(body);
    for (let i: uint32 = 0; i < body.rows.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        const op = body.row(id).operation;
        const run = is<Write>(op) ? links.link(body, facts, id, op.value) : new Run<Prefix>(0, 0);
        facts.prefix.append(run);
    }
}
