import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { type Action, type ActionId, FirstStore, Select } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { type Answer, Empty, Possible, Replace, ResumeWaiting, type RouteId, type Start } from "@core/bodies/ways";
import type { OperationId } from "@core/operations/operation";
import type { SlotId } from "@core/storage/slot";
import type { Outline } from "@program/rows/outline";
import type { Projection } from "@program/targets/control/releases";
import { is, type mut, type uint32 } from "@platform/core";
import { inputSlot } from "../../layout/model/input.js";

// The previous contents require their own binding even when ending them needs no JS.
export function replaces(code: Verified, id: OperationId): boolean {
    const starts = code.starts(id);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const at = code.at(starts, i);
        if (!is<Replace>(code.start(at).site) || !is<Possible>(code.answer(at))) continue;
        if (!is<FirstStore>(code.replaced(at))) return true;
    }
    return false;
}

// A literal cannot hide a binding still needed by a projected action. Keep
// the original action id for placing that binding outside its JS handler.
export class ActionReads {
    private heads: Uint32Vector;
    private actions: IdList<Action>;
    private reads: PairIndex;

    constructor(code: Verified, projection: Projection, outline: Outline) {
        this.heads = zeros(code.body.operationCount() + 1);
        this.actions = new IdList<Action>();
        this.reads = new PairIndex();
        let pending = new Pending(code.actionCount());
        // Empty arms have no instruction of their own. Their bindings must
        // already exist where the surrounding statement runs.
        let empty = zeros(code.body.operationCount());
        let more = zeros(code.startCount());
        for (let i: uint32 = 0; i < code.startCount(); i += 1) {
            const site = code.start(new Id<Start>(i)).site;
            if (!is<Empty>(site)) continue;
            const owner = outline.owner(site.block.position);
            if (owner === 0) continue;
            more.replace(i, empty.at(owner - 1));
            empty.replace(owner - 1, i + 1);
        }
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            this.heads.replace(id.position, this.actions.count());
            const starts = code.starts(id);
            for (let i: uint32 = 0; i < starts.count; i += 1) {
                const at = code.at(starts, i);
                pending.follow(code, id, code.answer(at));
            }
            for (let i = empty.at(id.position); i !== 0; i = more.at(i - 1)) {
                pending.follow(code, id, code.answer(new Id<Start>(i - 1)));
            }
            while (pending.open.count() !== 0) {
                const action = pending.open.pop();
                pending.successors(code, id, action);
                if (projection.work(action)) this.record(code, id, action);
            }
            this.heads.replace(id.position + 1, this.actions.count());
        }
    }

    private record(this: mut<ActionReads>, code: Verified, id: OperationId, action: ActionId): void {
        const uses = code.uses(action);
        if (uses.count === 0) return;
        this.actions.append(action);
        for (let i: uint32 = 0; i < uses.count; i += 1) {
            const slot = inputSlot(code, code.use(code.at(uses, i)));
            if (slot !== null) this.reads.insert(id.position, slot.position, 1);
        }
    }

    at(id: OperationId, slot: SlotId): boolean { return this.reads.lookup(id.position, slot.position) !== null; }

    first(id: OperationId): uint32 { return this.heads.at(id.position); }
    after(id: OperationId): uint32 { return this.heads.at(id.position + 1); }
    action(index: uint32): ActionId { return this.actions.at(index); }
}

// Traverse both arms and failed ends for storage only. Do not select an exit.
class Pending {
    open: IdList<Action>;
    private seen: Uint32Vector;

    constructor(count: uint32) {
        this.open = new IdList<Action>();
        this.seen = zeros(count);
    }

    private add(this: mut<Pending>, id: OperationId, action: ActionId | null): void {
        if (action === null || this.seen.at(action.position) === id.position + 1) return;
        this.seen.replace(action.position, id.position + 1);
        this.open.append(action);
    }

    follow(this: mut<Pending>, code: Verified, id: OperationId, answer: Answer): void {
        if (!is<Possible>(answer)) return;
        let route: RouteId = answer.route;
        for (;;) {
            const row = code.route(route);
            this.add(id, row.first);
            const to = row.to;
            if (!is<ResumeWaiting>(to)) return;
            route = code.waiting(to.waiting).resume;
        }
    }

    successors(this: mut<Pending>, code: Verified, id: OperationId, action: ActionId): void {
        const row = code.action(action);
        this.add(id, row.then);
        const work = row.work;
        if (is<Select>(work)) {
            this.add(id, work.yes);
            this.add(id, work.no);
        }
        this.follow(code, id, row.failure);
    }
}
