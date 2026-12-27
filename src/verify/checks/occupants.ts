import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { wholeSlot } from "../../core/bodies/fillers.js";
import { Action, ByFlag, FlagChange, Lose, RunEnd, Select } from "../../core/bodies/release.js";
import { Value } from "../../core/bodies/ways.js";
import type { Verified } from "../../core/bodies/verified.js";
import { CaptureSlot, InputSlot, Slot } from "../../core/storage/slot.js";
import { is, type mut, type uint32 } from "../../platform/core.js";

export const localDuty: uint32 = 1;
export const retainedDuty: uint32 = 2;
export const receiverDuty: uint32 = 3;

const vacant: uint32 = 0;
const occupied: uint32 = 1;
const guarded: uint32 = 2;

// Intern the children of each changed node. Equal subtrees have one
// identity, so a join descends only into the differing parts of the state.
export class Occupants {
    private pairs: PairIndex;
    private flags: Uint32Vector;
    private guardedSlots: Uint32Vector;
    private changes: PairIndex;
    private readonly width: uint32;
    valid: boolean;
    retained: uint32;
    receiver: uint32 | null;

    constructor(code: Verified) {
        this.pairs = new PairIndex();
        this.flags = zeros(code.body.slotCount());
        this.guardedSlots = zeros(code.flagCount());
        this.changes = new PairIndex();
        let width: uint32 = 1;
        while (width < code.body.slotCount() && width < 0x8000_0000) width *= 2;
        this.width = width;
        this.valid = true;
        this.retained = 0;
        this.receiver = null;
    }

    initial(this: mut<Occupants>, code: Verified, duties: Uint32Vector): uint32 {
        for (let i: uint32 = 0; i < code.changeCount(); i += 1) {
            const row = code.change(new Id<FlagChange>(i));
            const at = row.at;
            const cut = is<Id<Action>>(at) ? code.startCount() + at.position : at.position;
            if (row.unless === null) this.changes.insert(cut, row.flag.position, row.value ? occupied : vacant);
        }
        for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
            const work = code.action(new Id<Action>(i)).work;
            const release = is<RunEnd>(work) ? code.release(work.step) : null;
            const yes = is<Select>(work) && work.yes !== null ? code.action(work.yes).work : null;
            const loss = is<Lose>(yes) && is<Value>(yes.result) ? yes.result.slot : null;
            const slot = release !== null ? wholeSlot(code.body, release.place) : loss;
            const flag = release !== null && is<ByFlag>(release.when) ? release.when.flag : is<Select>(work) ? work.flag : null;
            if (slot === null || flag === null) continue;
            const owner = this.guardedSlots.at(flag.position);
            if (owner !== 0 && owner !== slot.position + 1) this.valid = false;
            this.guardedSlots.replace(flag.position, slot.position + 1);
            const prior = this.flags.at(slot.position);
            if (prior !== 0 && prior !== flag.position + 1) this.valid = false;
            this.flags.replace(slot.position, flag.position + 1);
            const input = is<InputSlot | CaptureSlot>(code.body.slot(slot).role);
            if (code.flag(flag).start !== input) this.valid = false;
        }
        let root: uint32 = 0;
        for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
            if (duties.at(i) === 0) continue;
            if (duties.at(i) === receiverDuty) this.receiver = i;
            if (duties.at(i) === retainedDuty) {
                const width = this.width;
                const prior = this.retained;
                const keep = this.set(prior, width, i, occupied);
                this.retained = keep;
            }
            if (is<InputSlot | CaptureSlot>(code.body.slot(new Id<Slot>(i)).role)) {
                const width = this.width;
                root = this.set(root, width, i, occupied);
            }
        }
        return root;
    }

    private pair(this: mut<Occupants>, left: uint32, right: uint32): uint32 {
        if (left === 0 && right === 0) return 0;
        const next = this.pairs.count() + 1;
        return this.pairs.insert(left, right, next) ?? next;
    }

    private left(root: uint32): uint32 { return root === 0 ? 0 : this.pairs.leftAt(root - 1); }
    private right(root: uint32): uint32 { return root === 0 ? 0 : this.pairs.rightAt(root - 1); }

    private get(root: uint32, slot: uint32): uint32 {
        let at = root;
        let bit = this.width;
        while (at !== 0 && bit > 1) {
            bit /= 2;
            at = (slot & bit) === 0 ? this.left(at) : this.right(at);
        }
        return at;
    }

    // A presence test is also a fact on entry to the selected arm.
    branch(this: mut<Occupants>, state: uint32, flag: uint32, yes: boolean): uint32 | null {
        const id = this.guardedSlots.at(flag);
        if (id === 0) return state;
        const value = yes ? occupied : vacant;
        const actual = this.get(state, id - 1);
        if (actual !== guarded) return actual === value ? state : null;
        const width = this.width;
        return this.set(state, width, id - 1, value);
    }

    private set(this: mut<Occupants>, root: uint32, width: uint32, slot: uint32, value: uint32): uint32 {
        if (width === 1) return value;
        let left = this.left(root);
        let right = this.right(root);
        const bit = width / 2;
        if ((slot & bit) === 0) left = this.set(left, bit, slot, value);
        else right = this.set(right, bit, slot, value);
        return this.pair(left, right);
    }

    private merge(this: mut<Occupants>, a: uint32, b: uint32, first: uint32, width: uint32): uint32 {
        if (a === b) return a;
        if (width === 1) {
            if (this.flags.at(first) === 0) this.valid = false;
            return guarded;
        }
        const bit = width / 2;
        const al = this.left(a);
        const bl = this.left(b);
        const ar = this.right(a);
        const br = this.right(b);
        const left = this.merge(al, bl, first, bit);
        const right = this.merge(ar, br, first + bit, bit);
        return this.pair(left, right);
    }

    join(this: mut<Occupants>, a: uint32, b: uint32): uint32 {
        const width = this.width;
        return this.merge(a, b, 0, width);
    }

    change(this: mut<Occupants>, root: uint32, slot: uint32, filled: boolean, cut: uint32 | null, conditional: boolean): uint32 {
        const flag = this.flags.at(slot);
        const old = this.get(root, slot);
        const next = filled ? occupied : vacant;
        if (!conditional && (old === next || old === guarded)) this.valid = false;
        if (flag !== 0 && cut !== null) {
            const assigned = this.changes.lookup(cut, flag - 1);
            if (assigned === null || assigned !== next) this.valid = false;
        }
        const width = this.width;
        return this.set(root, width, slot, next);
    }
}
