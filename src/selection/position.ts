// Lowering §33.2. A producer returning a selected position of one input.
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { Fillers, wholeSlot } from "@core/bodies/fillers";
import type { Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import { Leave, Protect, ReturnExit } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { Borrow, Write } from "@core/operations/transfer";
import type { Constant } from "@core/storage/constant";
import type { InstanceKey } from "@core/storage/key";
import { ElementStep, TargetStep } from "@core/storage/place";
import { InputSlot, type Slot, type SlotId } from "@core/storage/slot";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindArray, kindList, kindUInt32 } from "@types/domains/domains";

class Selected implements ImplicitlyCopyable {
    readonly input: uint32;
    readonly index: SlotId | Id<Constant>;

    constructor(input: uint32, index: SlotId | Id<Constant>) {
        this.input = input;
        this.index = index;
    }
}

// Follow this return's support, never a representative from the other returns.
export function returnedPosition(code: Verified, id: OperationId): Selected | null {
    const op = code.body.row(id).operation;
    if (!is<Leave>(op) || !is<ReturnExit>(op.exit) || op.exit.value === null) return null;
    const uses = code.uses(id);
    if (uses.count !== 1) return null;
    const rights = code.use(code.at(uses, 0)).support;
    if (rights.count !== 1) return null;
    const right = code.support(code.at(rights, 0));
    const result = wholeSlot(code.body, right.at);
    if (right.grant === null || right.parent !== null || result === null || !result.same(op.exit.value)) return null;
    const grant = code.body.row(right.grant).operation;
    if (!is<Borrow>(grant)) return null;
    const place = code.body.place(grant.place);
    const root = place.root;
    if (!is<Id<Slot>>(root) || place.steps.count !== 2) return null;
    const input = code.body.slot(root).role;
    if (!is<InputSlot>(input) || !is<TargetStep>(code.body.step(code.body.at(place.steps, 0)))) return null;
    const last = code.body.step(code.body.at(place.steps, 1));
    return is<ElementStep>(last) ? new Selected(input.position, last.index) : null;
}

function ownerOf(program: Program, code: Verified): uint32 | null {
    let owner: uint32 | null = null;
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        // A result crossing a finalizer needs its position carried through the pending exit.
        if (is<Protect>(op) && op.finalizer !== null) return null;
        if (is<Leave>(op) && is<ReturnExit>(op.exit)) {
            const selected = returnedPosition(code, id);
            if (selected === null || (owner !== null && owner !== selected.input)) return null;
            const key = selected.index;
            if (is<Id<Slot>>(key) && !program.types.kind(code.body.slot(key).type).same(kindUInt32)) return null;
            owner = selected.input;
        }
    }
    return owner;
}

function initialized(code: Verified, fillers: Fillers, slot: SlotId, call: OperationId): boolean {
    const by = fillers.source(slot);
    if (by === null) return false;
    if (by.same(call)) return true;
    const write = code.body.row(by).operation;
    if (!is<Write>(write) || !is<Id<Slot>>(write.value)) return false;
    const source = fillers.source(write.value);
    return source !== null && source.same(call);
}

export class Positions {
    private holders: PairIndex;
    private owners: PairIndex;

    constructor() {
        this.holders = new PairIndex();
        this.owners = new PairIndex();
    }

    collect(this: mut<Positions>, program: Program, body: uint32, code: Verified): void {
        let fillers: Fillers | null = null;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const live = code.live(id);
            for (let i: uint32 = 0; i < live.count; i += 1) {
                const rights = code.livePlace(code.at(live, i)).supports;
                if (rights.count !== 1) continue;
                const right = code.support(code.at(rights, 0));
                const grant = right.grant;
                if (grant === null || this.holders.lookup(body, grant.position) !== null) continue;
                const call = code.body.row(grant).operation;
                if (!is<Call>(call) || !is<Id<InstanceKey>>(call.target)) continue;
                const holder = wholeSlot(code.body, right.at);
                const backing = wholeSlot(code.body, right.backing);
                if (holder === null || backing === null || !code.body.slot(backing).content.owned()) continue;
                const kind = program.types.kind(code.body.slot(backing).type);
                if (!kind.same(kindList) && !kind.same(kindArray)) continue;
                if (fillers === null) fillers = new Fillers(code.body);
                if (!initialized(code, fillers, holder, grant)) continue;
                const callee = program.instance(call.target);
                if (callee.application.owner !== null || callee.form.waits || callee.form.yields || callee.signature.content.owned()) continue;
                const owner = ownerOf(program, callee.code);
                if (owner === null || owner >= call.inputs.count) continue;
                const actual = code.body.taken(code.body.at(call.inputs, owner));
                if (!is<Id<Slot>>(actual)) continue;
                const input = fillers.lent(actual);
                const root = input === null ? null : wholeSlot(code.body, input.place);
                if (root === null || !root.same(backing)) continue;
                this.holders.insert(body, grant.position, holder.position);
                this.owners.insert(body, holder.position, backing.position);
            }
        }
    }

    holder(body: uint32, call: OperationId): SlotId | null {
        const at = this.holders.lookup(body, call.position);
        return at === null ? null : new Id<Slot>(at);
    }

    owner(body: uint32, slot: SlotId): SlotId | null {
        const at = this.owners.lookup(body, slot.position);
        return at === null ? null : new Id<Slot>(at);
    }
}
