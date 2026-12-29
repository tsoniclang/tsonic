// Lowering §33. Bind every producer path to the actual owner at this call.
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { Fillers, wholeSlot } from "@core/bodies/fillers";
import type { Support } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import type { OperationId } from "@core/operations/operation";
import type { InstanceKey } from "@core/storage/key";
import type { Run, VerifiedPool } from "@core/storage/run";
import type { Slot, SlotId } from "@core/storage/slot";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import { initialized, type Paths, Returns, supports } from "./paths.js";

export class Landing implements ImplicitlyCopyable {
    readonly paths: Paths;
    readonly base: uint32;
    constructor(paths: Paths, base: uint32) {
        this.paths = paths;
        this.base = base;
    }
}

function backing(
    code: Verified,
    fillers: Fillers,
    call: Call,
    input: uint32,
    rights: Run<Support, VerifiedPool>,
): SlotId | null {
    if (input >= call.inputs.count) {
        return null;
    }
    const actual = code.body.taken(code.body.at(call.inputs, input));
    if (!is<Id<Slot>>(actual)) {
        return null;
    }
    const loan = fillers.lent(actual);
    if (loan === null) {
        return null;
    }
    const root = wholeSlot(code.body, loan.place);
    if (root === null || !code.body.slot(root).content.owned() || !supports(code, rights, root)) {
        return null;
    }
    return root;
}

export class Positions {
    returns: Returns;
    private holders: PairIndex;
    private slots: PairIndex;
    private landings: List<Landing>;
    private owners: Uint32Vector;

    constructor(program: Program) {
        this.returns = new Returns(program);
        this.holders = new PairIndex();
        this.slots = new PairIndex();
        this.landings = createList<Landing>();
        this.owners = new Uint32Vector(0xffff_ffff);
    }

    collect(this: mut<Positions>, program: Program, selection: Selection, body: uint32, code: Verified): void {
        let fillers: Fillers | null = null;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const live = code.live(id);
            for (let i: uint32 = 0; i < live.count; i += 1) {
                const rights = code.livePlace(code.at(live, i)).supports;
                if (rights.count === 0) {
                    continue;
                }
                const right = code.support(code.at(rights, 0));
                const grant = right.grant;
                if (grant === null || this.holders.lookup(body, grant.position) !== null) {
                    continue;
                }
                const call = code.body.row(grant).operation;
                if (!is<Call>(call)) {
                    continue;
                }
                const target = selection.index.target(body, grant, call);
                if (!is<Id<InstanceKey>>(target)) {
                    continue;
                }
                const holder = wholeSlot(code.body, right.at);
                if (holder === null || code.body.slot(holder).content.owned()) {
                    continue;
                }
                if (fillers === null) {
                    fillers = new Fillers(code.body);
                }
                if (!initialized(code, fillers, holder, grant)) {
                    continue;
                }
                if (!singleGrant(code, rights, holder, grant)) {
                    continue;
                }
                const paths = this.returns.collect(program, selection, target);
                if (paths === null) {
                    continue;
                }
                const base = this.owners.count();
                for (let offset: uint32 = 0; offset < paths.count; offset += 1) {
                    const route = this.returns.route(paths, offset);
                    const owner = backing(code, fillers, call, route.input, rights);
                    if (owner === null) {
                        break;
                    }
                    this.owners.append(owner.position);
                }
                if (this.owners.count() - base !== paths.count) {
                    this.owners.truncate(base);
                    continue;
                }
                this.holders.insert(body, grant.position, holder.position);
                this.slots.insert(body, holder.position, rowCount(this.landings));
                appendRow(this.landings, new Landing(paths, base));
            }
        }
    }

    holder(body: uint32, call: OperationId): SlotId | null {
        const at = this.holders.lookup(body, call.position);
        return at === null ? null : new Id<Slot>(at);
    }

    landing(body: uint32, slot: SlotId): Landing | null {
        const at = this.slots.lookup(body, slot.position);
        return at === null ? null : rowAt(this.landings, at);
    }

    owner(landing: Landing, offset: uint32): SlotId {
        return new Id<Slot>(this.owners.at(landing.base + offset));
    }
}

function singleGrant(code: Verified, rights: Run<Support, VerifiedPool>, holder: SlotId, grant: OperationId): boolean {
    for (let i: uint32 = 0; i < rights.count; i += 1) {
        const right = code.support(code.at(rights, i));
        const at = wholeSlot(code.body, right.at);
        if (
            at === null ||
            !at.same(holder) ||
            right.grant === null ||
            !right.grant.same(grant) ||
            right.parent !== null
        ) {
            return false;
        }
    }
    return true;
}
