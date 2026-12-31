import { IdList } from "../../base/identity/list.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { FieldStep, type PlaceId } from "../../core/storage/place.js";
import { type OperationId, type OperationRow } from "../../core/operations/operation.js";
import { Write } from "../../core/operations/transfer.js";
import {
    Action,
    type ActionId,
    type Frame,
    Always,
    Possible,
    type Route,
    type Work,
    ByFlag,
    Conditional,
    FirstStore,
    type FlagId,
    Occupied,
    Replace,
    type Replacement,
    type ReplacementId,
    type Start,
    FlagChange,
    Install,
    Lose,
    RunEnd,
    Select,
} from "../../core/bodies/release.js";
import { Value } from "../../core/bodies/ways.js";
import type { Verified } from "../../core/bodies/verified.js";
import { CaptureSlot, InputSlot, Slot, type SlotId } from "../../core/storage/slot.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";

export const localDuty: uint32 = 1;
export const retainedDuty: uint32 = 2;
export const receiverDuty: uint32 = 3;
export const plainReceiver: uint32 = 4;
export const marker: uint32 = 5;
export const storageDuty: uint32 = 6;

// Append one position per constructor field. Even a trivial field can
// determine whether the complete object owes its hook.
export function positionOf(code: Verified, id: PlaceId, receiver: uint32 | null): SlotId | null {
    const place = code.body.place(id);
    const root = place.root;
    if (!is<Id<Slot>>(root)) {
        return null;
    }
    if (place.steps.count === 0) {
        return root;
    }
    if (receiver === null || root.position !== receiver || place.steps.count !== 1) {
        return null;
    }
    const step = code.body.step(code.body.rows.pool.at(place.steps, 0));
    return is<FieldStep>(step) ? new Id<Slot>(code.body.slotCount() + step.position) : null;
}

const vacant: uint32 = 0;
const occupied: uint32 = 1;
const guarded: uint32 = 2;
const idle: uint32 = 3;
// At Replace this value is held by the write, until Install on either outcome.
const heldIdle: uint32 = 4;
// The flag still tells whether the slot is present. If present, its
// current arm is known to have no cleanup duty.
const guardedIdle: uint32 = 5;
// These leaves have no end obligation. A differing predecessor loses
// definite presence, without introducing a cleanup flag.
const present: uint32 = 6;
const constructing: uint32 = 7;

// Intern the children of each changed node. Equal subtrees have one
// identity, so a join descends only into the differing parts of the state.
export class Occupants {
    private pairs: PairIndex;
    private flags: Uint32Vector;
    private guardedSlots: Uint32Vector;
    private changes: PairIndex;
    private parts: PairIndex;
    private published: Uint32Vector;
    private matched: uint32;
    private orders: PairIndex;
    readonly width: uint32;
    valid: boolean;
    retained: uint32;
    readonly receiver: uint32 | null;
    private readonly base: uint32;
    private readonly starts: uint32;

    constructor(code: Verified, count: uint32, receiver: SlotId | null) {
        this.base = code.body.slotCount();
        this.starts = code.startCount();
        this.pairs = new PairIndex();
        this.flags = zeros(count);
        this.guardedSlots = zeros(code.flagCount());
        this.changes = new PairIndex();
        this.parts = new PairIndex();
        this.published = new Uint32Vector(this.starts);
        this.matched = 0;
        this.orders = new PairIndex();
        let width: uint32 = 1;
        while (width < count && width < 0x8000_0000) {
            width *= 2;
        }
        this.width = width;
        this.valid = true;
        this.retained = 0;
        this.receiver = receiver === null ? null : receiver.position;
    }

    // A Select can ask whether a field is present before a whole end.
    // Order comparisons are also written by Install, but on both fields.
    private fieldFlags(this: mut<Occupants>, code: Verified): void {
        let owners = zeros(code.flagCount());
        const many = this.flags.count() + 1;
        for (let i: uint32 = 0; i < code.changeCount(); i += 1) {
            const row = code.change(new Id<FlagChange>(i));
            const at = row.at;
            if (!is<Id<Action>>(at)) {
                continue;
            }
            const work = code.action(at).work;
            if (!is<Install>(work)) {
                continue;
            }
            const slot = positionOf(code, work.place, this.receiver);
            if (slot === null || slot.position < this.base) {
                continue;
            }
            this.orders.insert(row.flag.position, slot.position + 1, row.value ? 1 : 0);
            const prior = owners.at(row.flag.position);
            const same = row.value && (prior === 0 || prior === slot.position + 1);
            owners.replace(row.flag.position, same ? slot.position + 1 : many);
        }
        for (let i: uint32 = 0; i < code.flagCount(); i += 1) {
            const owner = owners.at(i);
            if (owner === 0 || owner === many) {
                continue;
            }
            this.guardedSlots.replace(i, owner);
            this.flags.replace(owner - 1, i + 1);
        }
    }
    field(flag: uint32): uint32 {
        const slot = this.guardedSlots.at(flag);
        return slot > this.base ? slot : 0;
    }
    compares(flag: uint32, first: uint32, second: uint32): boolean {
        return (this.orders.lookup(flag, first) ?? 1) === 0 && (this.orders.lookup(flag, second) ?? 0) === 1;
    }
    clears(cut: uint32, flag: uint32): boolean {
        return (this.changes.lookup(cut, flag) ?? occupied) === vacant;
    }
    keeps(cut: uint32, slot: uint32): boolean {
        const flag = this.flags.at(slot);
        return flag === 0 || !this.clears(cut, flag - 1);
    }
    scan(code: Verified, work: Work): boolean {
        if (!is<Select>(work) || this.field(work.flag.position) === 0 || work.no === null) {
            return false;
        }
        const next = code.action(work.no).work;
        return is<Select>(next) && this.field(next.flag.position) !== 0 && next.no !== null;
    }

    // The guarded release of a moved field and its take can use different
    // places. Index by root and field path up to the first arm projection.
    // Key zero on a path stores its flag. Field keys start at one.
    private part(this: mut<Occupants>, code: Verified, id: PlaceId): uint32 | null {
        const place = code.body.place(id);
        const root = place.root;
        if (!is<Id<Slot>>(root)) {
            return null;
        }
        let key = root.position;
        for (let i: uint32 = 0; i < place.steps.count; i += 1) {
            const step = code.body.step(code.body.at(place.steps, i));
            if (!is<FieldStep>(step)) {
                break;
            }
            const next = this.base + this.parts.count();
            key = this.parts.insert(key, step.position + 1, next) ?? next;
        }
        return key === root.position ? null : key;
    }

    private indexChanges(this: mut<Occupants>, code: Verified): void {
        for (let i: uint32 = 0; i < code.changeCount(); i += 1) {
            const row = code.change(new Id<FlagChange>(i));
            const at = row.at;
            const cut = is<Id<Action>>(at) ? code.startCount() + at.position : at.position;
            if (row.unless !== null) {
                // Only a field installation can condition an arrival change.
                if (cut < this.starts) {
                    this.valid = false;
                }
                continue;
            }
            const prior = this.changes.insert(cut, row.flag.position, row.value ? occupied : vacant);
            if (cut < this.starts && prior === null) {
                this.published.extend(cut + 1);
                const count = this.published.at(cut);
                this.published.replace(cut, count + 1);
            }
        }
    }

    private guard(
        this: mut<Occupants>,
        code: Verified,
        flag: FlagId,
        slot: SlotId | null,
        place: PlaceId | null,
    ): void {
        if (slot === null) {
            const path = place === null ? null : this.part(code, place);
            if (path !== null) {
                const old = this.parts.insert(path, 0, flag.position + 1);
                if (old !== null && old !== flag.position + 1) {
                    this.valid = false;
                }
            }
            return;
        }
        const owner = this.guardedSlots.at(flag.position);
        if (owner !== 0 && owner !== slot.position + 1) {
            this.valid = false;
        }
        this.guardedSlots.replace(flag.position, slot.position + 1);
        const prior = this.flags.at(slot.position);
        if (prior !== 0 && prior !== flag.position + 1) {
            this.valid = false;
        }
        this.flags.replace(slot.position, flag.position + 1);
        const input = slot.position < this.base && is<InputSlot | CaptureSlot>(code.body.slot(slot).role);
        if (code.flag(flag).start !== input) {
            this.valid = false;
        }
    }

    // A replacement can sample occupancy even when no hook is owed.
    // The write determines the destination, including a constructor field.
    private replacement(this: mut<Occupants>, code: Verified, write: OperationId, key: ReplacementId): void {
        const prior = code.replacement(key);
        if (!is<Conditional>(prior)) {
            return;
        }
        const op = code.body.row(write).operation;
        const yes = code.replacement(prior.yes);
        if (!is<Write>(op) || !is<Occupied>(yes) || !is<FirstStore>(code.replacement(prior.no))) {
            this.valid = false;
            return;
        }
        const root = code.body.place(op.place).root;
        if (!is<Id<Slot>>(root) || !root.same(code.remaining(yes.parts).source)) {
            this.valid = false;
            return;
        }
        const slot = positionOf(code, op.place, this.receiver);
        this.guard(code, prior.flag, slot, op.place);
    }

    private replacementFlags(this: mut<Occupants>, code: Verified): void {
        for (let i: uint32 = 0; i < code.facts.replaced.count(); i += 1) {
            const start = new Id<Start>(i);
            const prior = code.facts.replaced.at(start);
            if (prior !== null) {
                const site = code.start(start).site;
                if (!is<Replace>(site)) {
                    this.valid = false;
                    return;
                }
                this.replacement(code, site.write, prior);
            }
        }
        const frames: borrow<PairIndex> = code.facts.frameWrites;
        for (let i: uint32 = 0; i < frames.count(); i += 1) {
            this.replacement(code, new Id<OperationRow>(frames.leftAt(i)), new Id<Replacement>(frames.valueAt(i)));
        }
    }

    initial(this: mut<Occupants>, code: Verified, duties: Uint32Vector): uint32 {
        this.indexChanges(code);
        if (this.receiver !== null) {
            this.fieldFlags(code);
        }
        if (code.flagCount() !== 0 && code.replacementCount() !== 0) {
            this.replacementFlags(code);
        }
        for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
            const work = code.action(new Id<Action>(i)).work;
            const release = is<RunEnd>(work) ? code.release(work.step) : null;
            const yes = is<Select>(work) && work.yes !== null ? code.action(work.yes).work : null;
            const loss = is<Lose>(yes) && is<Value>(yes.result) ? yes.result.slot : null;
            const slot = release !== null ? positionOf(code, release.place, this.receiver) : loss;
            const flag =
                release !== null && is<ByFlag>(release.when) ? release.when.flag : is<Select>(work) ? work.flag : null;
            if (flag === null) {
                continue;
            }
            this.guard(code, flag, slot, release === null ? null : release.place);
        }
        let retained: uint32 = 0;
        let root: uint32 = 0;
        const width = this.width;
        for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
            if (duties.at(i) === retainedDuty) {
                retained = this.set(retained, width, i, occupied);
            }
            if (is<InputSlot | CaptureSlot>(code.body.slot(new Id<Slot>(i)).role)) {
                root = this.set(root, width, i, duties.at(i) === 0 ? present : occupied);
            }
        }
        this.retained = retained;
        return root;
    }

    private pair(this: mut<Occupants>, left: uint32, right: uint32): uint32 {
        if (left === 0 && right === 0) {
            return 0;
        }
        const next = this.pairs.count() + 1;
        return this.pairs.insert(left, right, next) ?? next;
    }
    private left(root: uint32): uint32 {
        return root === 0 ? 0 : this.pairs.leftAt(root - 1);
    }
    private right(root: uint32): uint32 {
        return root === 0 ? 0 : this.pairs.rightAt(root - 1);
    }

    private get(root: uint32, slot: uint32): uint32 {
        let at = root;
        let bit = this.width;
        while (at !== 0 && bit > 1) {
            bit /= 2;
            at = (slot & bit) === 0 ? this.left(at) : this.right(at);
        }
        return at;
    }
    ready(root: uint32, slot: uint32): boolean {
        const value = this.get(root, slot);
        return value === present || value === occupied || value === idle;
    }
    building(root: uint32, slot: uint32): boolean {
        return this.get(root, slot) === constructing;
    }
    begin(this: mut<Occupants>, root: uint32, slot: uint32): uint32 {
        const width = this.width;
        const old = this.get(root, slot);
        if (old !== vacant && old !== present) {
            this.valid = false;
        }
        return this.set(root, width, slot, constructing);
    }
    plain(this: mut<Occupants>, root: uint32, slot: uint32, filled: boolean): uint32 {
        const width = this.width;
        return this.set(root, width, slot, filled ? present : vacant);
    }
    quiet(root: uint32, slot: uint32): boolean {
        return this.get(root, slot) === idle;
    }
    narrow(this: mut<Occupants>, root: uint32, slot: uint32): uint32 {
        const value = this.get(root, slot);
        if (value !== occupied && value !== idle) {
            this.valid = false;
        }
        const width = this.width;
        return this.set(root, width, slot, idle);
    }
    held(root: uint32, slot: uint32): boolean {
        return this.get(root, slot) === heldIdle;
    }
    hold(this: mut<Occupants>, root: uint32, slot: uint32, held: boolean): uint32 {
        const width = this.width;
        return this.set(root, width, slot, held ? heldIdle : vacant);
    }

    private fields(this: mut<Occupants>, root: uint32): uint32 {
        const width = this.width;
        let result = root;
        for (let i = this.base; i < this.flags.count(); i += 1) {
            const field = this.get(root, i);
            if (field === vacant || field === guarded || field === guardedIdle) {
                this.valid = false;
            }
            result = this.set(result, width, i, vacant);
        }
        return result;
    }

    // The whole-object arm of a Select consumes the receiver. On its
    // sibling the receiver can go only if construction was incomplete.
    combine(this: mut<Occupants>, a: uint32, b: uint32, duties: Uint32Vector): uint32 {
        const receiver = this.receiver;
        let left = a;
        let right = b;
        if (receiver !== null && this.get(a, receiver) !== this.get(b, receiver)) {
            if (this.get(a, receiver) === vacant) {
                right = this.unwind(b, duties);
            }
            if (this.get(b, receiver) === vacant) {
                left = this.unwind(a, duties);
            }
        }
        return this.join(left, right);
    }
    // A pause keeps exactly the local duties in its frame, apart from
    // the outstanding request or the item awaiting delivery.
    saved(this: mut<Occupants>, root: uint32, duties: Uint32Vector, code: Verified, frame: Frame): boolean {
        const width = this.width;
        let rest = root;
        const task = frame.outstanding;
        const ready = frame.ready;
        if (task !== null) {
            rest = this.set(rest, width, task.position, vacant);
        }
        if (ready !== null) {
            rest = this.set(rest, width, ready.position, vacant);
        }
        for (let i: uint32 = 0; i < frame.live.count; i += 1) {
            const live = code.livePlace(code.at(frame.live, i));
            if (!live.owner) {
                continue;
            }
            const slot = code.body.place(live.place).root;
            if (!is<Id<Slot>>(slot)) {
                return false;
            }
            if (duties.at(slot.position) === retainedDuty) {
                continue;
            }
            rest = this.set(rest, width, slot.position, vacant);
        }
        return this.clean(rest, this.retained, width, 0, duties);
    }

    finished(this: mut<Occupants>, root: uint32, duties: Uint32Vector): boolean {
        const state = this.unwind(root, duties);
        return this.clean(state, this.retained, this.width, 0, null);
    }
    private unwind(this: mut<Occupants>, root: uint32, duties: Uint32Vector): uint32 {
        const receiver = this.receiver;
        let state = root;
        const width = this.width;
        if (receiver !== null && this.get(root, receiver) !== vacant) {
            let complete = true;
            for (let i = this.base; i < duties.count(); i += 1) {
                if (this.get(root, i) === vacant) {
                    complete = false;
                }
                if (duties.at(i) === marker) {
                    state = this.set(state, width, i, vacant);
                }
            }
            if (complete && duties.at(receiver) === receiverDuty) {
                this.valid = false;
            }
            state = this.set(state, width, receiver, vacant);
        }
        return state;
    }

    // A suspension may omit dead storage. Its logical end remains in
    // the route and must still be consumed at exit.
    private clean(root: uint32, retained: uint32, width: uint32, base: uint32, pause: Uint32Vector | null): boolean {
        if (root === retained) {
            return true;
        }
        if (width === 1) {
            if (root === present || root === constructing) {
                return retained === vacant;
            }
            if (pause !== null && pause.at(base) === storageDuty) {
                return true;
            }
            if (root === guardedIdle) {
                return retained === vacant;
            }
            return root === idle && retained !== guarded;
        }
        const half = width / 2;
        return (
            this.clean(this.left(root), this.left(retained), half, base, pause) &&
            this.clean(this.right(root), this.right(retained), half, base + half, pause)
        );
    }

    // A presence test is also a fact on entry to the selected arm.
    branch(this: mut<Occupants>, state: uint32, flag: uint32, yes: boolean): uint32 | null {
        const id = this.guardedSlots.at(flag);
        if (id === 0) {
            return state;
        }
        const actual = this.get(state, id - 1);
        const value = yes ? (actual === guardedIdle ? idle : occupied) : vacant;
        if (actual !== guarded && actual !== guardedIdle) {
            return actual === value || (yes && actual === idle) ? state : null;
        }
        const width = this.width;
        return this.set(state, width, id - 1, value);
    }

    private set(this: mut<Occupants>, root: uint32, width: uint32, slot: uint32, value: uint32): uint32 {
        if (width === 1) {
            return value;
        }
        let left = this.left(root);
        let right = this.right(root);
        const bit = width / 2;
        if ((slot & bit) === 0) {
            left = this.set(left, bit, slot, value);
        } else {
            right = this.set(right, bit, slot, value);
        }
        return this.pair(left, right);
    }

    private merge(this: mut<Occupants>, a: uint32, b: uint32, first: uint32, width: uint32): uint32 {
        if (a === b) {
            return a;
        }
        if (width === 1) {
            if (a === present || b === present) {
                return vacant;
            }
            if (a === constructing || b === constructing) {
                const other = a === constructing ? b : a;
                if (other === vacant) {
                    return vacant;
                }
                if (this.flags.at(first) === 0) {
                    this.valid = false;
                }
                return guarded;
            }
            if (a === heldIdle || b === heldIdle) {
                this.valid = false;
            }
            if (a === idle || b === idle) {
                const other = a === idle ? b : a;
                return other === vacant && this.flags.at(first) !== 0 ? guardedIdle : other;
            }
            if ((a === guardedIdle && b === vacant) || (b === guardedIdle && a === vacant)) {
                return guardedIdle;
            }
            if (this.flags.at(first) === 0) {
                this.valid = false;
            }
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

    // A take into a frame vacates the body slot. The close action still
    // consumes the holding. A field take leaves the containing slot intact.
    drain(this: mut<Occupants>, code: Verified, cut: uint32, source: SlotId | PlaceId): void {
        let flag: uint32 = 0;
        if (is<Id<Slot>>(source)) {
            flag = this.flags.at(source.position);
        } else if (this.parts.count() !== 0) {
            const path = this.part(code, source);
            if (path !== null) {
                flag = this.parts.lookup(path, 0) ?? 0;
            }
        }
        if (flag === 0) {
            return;
        }
        if (!this.clears(cut, flag - 1)) {
            this.valid = false;
        }
        this.matched += 1;
    }

    // Each changed slot checks its own flag and value. Equal counts then
    // exclude assignments to any other flag, including on a revisited start.
    finishStart(this: mut<Occupants>, cut: uint32): void {
        const count: uint32 = cut < this.published.count() ? this.published.at(cut) : 0;
        if (this.matched !== count) {
            this.valid = false;
        }
        this.matched = 0;
    }

    change(
        this: mut<Occupants>,
        root: uint32,
        slot: uint32,
        filled: boolean,
        cut: uint32 | null,
        conditional: boolean,
    ): uint32 {
        const flag = this.flags.at(slot);
        const old = this.get(root, slot);
        const next = filled ? occupied : vacant;
        // Only Install can write over a possibly present idle arm.
        // Taking or ending it still requires the flag.
        const install = filled && cut !== null && cut >= this.starts;
        const needsGuard = old === guarded || (old === guardedIdle && !install);
        if (old === heldIdle || (!conditional && (old === next || needsGuard))) {
            this.valid = false;
        }
        if (flag !== 0 && cut !== null) {
            const assigned = this.changes.lookup(cut, flag - 1);
            if (cut < this.starts) {
                this.matched += 1;
            }
            const present = install && slot >= this.base && old === idle;
            if (assigned === null ? !present : assigned !== next) {
                this.valid = false;
            }
        }
        const width = this.width;
        const receiver = this.receiver;
        const before = !filled && receiver !== null && slot === receiver ? this.fields(root) : root;
        return this.set(before, width, slot, next);
    }
}

function sameAction(a: ActionId | null, b: ActionId | null): boolean {
    return a === null ? b === null : b !== null && a.same(b);
}

// The next round is shared by all winners. A pointwise merge after
// each Select would forget that every nonempty round ends one field.
export class Rounds {
    fields: Uint32Vector;
    failures: IdList<Route>;
    tails: Uint32Vector;
    private depths: Uint32Vector;
    private seen: PairIndex;
    private shape: Uint32Vector;
    private offset: uint32;

    constructor() {
        this.fields = new Uint32Vector(0xffff_ffff);
        this.failures = new IdList<Route>();
        this.tails = new Uint32Vector(0xffff_ffff);
        this.depths = new Uint32Vector(0xffff_ffff);
        this.seen = new PairIndex();
        this.shape = new Uint32Vector(0xffff_ffff);
        this.offset = 0;
    }
    private match(this: mut<Rounds>, item: uint32, depth: uint32): boolean {
        if (depth === 0) {
            this.shape.append(item);
        }
        const at = this.offset;
        this.offset += 1;
        return at < this.shape.count() && this.shape.at(at) === item;
    }

    private winner(this: mut<Rounds>, code: Verified, states: Occupants, test: Select, depth: uint32): boolean {
        let at = test.yes;
        const slot = states.field(test.flag.position);
        let last: uint32 = 0xffff_ffff;
        while (at !== null) {
            const action = code.action(at);
            const work = action.work;
            if (action.then !== null) {
                return false;
            }
            if (is<RunEnd>(work)) {
                const end = code.release(work.step);
                const field = positionOf(code, end.place, states.receiver);
                if (!is<Always>(end.when) || field === null || field.position + 1 !== slot) {
                    return false;
                }
                if (!states.clears(code.startCount() + at.position, test.flag.position)) {
                    return false;
                }
                const failure = action.failure;
                if (is<Possible>(failure)) {
                    this.failures.append(failure.route);
                    this.depths.append(depth + 1);
                }
                return this.match(0, depth);
            }
            if (!is<Select>(work)) {
                return false;
            }
            const other = states.field(work.flag.position);
            if (other === 0 || other >= last || other === slot || !this.match(other, depth)) {
                return false;
            }
            last = other;
            if (!sameAction(work.yes, test.no)) {
                if (work.yes === null) {
                    return false;
                }
                const compare = code.action(work.yes);
                const order = compare.work;
                if (!is<Select>(order) || compare.then !== null || !sameAction(order.yes, test.no)) {
                    return false;
                }
                if (!sameAction(order.no, work.no) || !states.compares(order.flag.position, slot, other)) {
                    return false;
                }
                if (!this.match(order.flag.position + 1, depth)) {
                    return false;
                }
            } else if (!this.match(0, depth)) {
                return false;
            }
            at = work.no;
        }
        return false;
    }

    private round(this: mut<Rounds>, code: Verified, states: Occupants, first: ActionId, depth: uint32): boolean {
        this.offset = 0;
        let id: ActionId | null = first;
        let last: uint32 = 0;
        while (id !== null) {
            const action = code.action(id);
            const test = action.work;
            if (!is<Select>(test) || (!id.same(first) && action.then !== null)) {
                return false;
            }
            const owner = states.field(test.flag.position);
            if (owner <= last || !this.match(owner, depth) || !this.winner(code, states, test, depth)) {
                return false;
            }
            if (depth === 0) {
                this.fields.append(owner - 1);
            }
            last = owner;
            id = test.no;
        }
        return this.offset === this.shape.count();
    }

    check(this: mut<Rounds>, code: Verified, states: Occupants, head: ActionId): boolean {
        if (!this.round(code, states, head, 0) || this.fields.count() < 3) {
            return false;
        }
        this.seen.insert(head.position, 0, 0);
        for (let n: uint32 = 0; n <= this.failures.count(); n += 1) {
            let id = n === 0 ? code.action(head).then : code.route(this.failures.at(n - 1)).first;
            let depth: uint32 = n === 0 ? 1 : this.depths.at(n - 1);
            while (depth < this.fields.count()) {
                if (id === null) {
                    return false;
                }
                const prior = this.seen.insert(id.position, 0, depth);
                if (prior === null ? !this.round(code, states, id, depth) : prior !== depth) {
                    return false;
                }
                id = code.action(id).then;
                depth += 1;
            }
            if (id !== null && states.scan(code, code.action(id).work)) {
                return false;
            }
            this.tails.append(id === null ? 0 : id.position + 1);
        }
        return true;
    }
}
