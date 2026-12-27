import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { noMembers, type SetId } from "../../base/identity/sets.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import type { OperationInputs } from "../../core/bodies/inputs.js";
import type { Course } from "../effects/course.js";
import type { Constant } from "../../core/storage/constant.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { ArmStep, ElementStep, EntryStep, FieldStep, PayloadStep, type Place, type PlaceId, SharedStep, type Step, stepType, TargetStep } from "../../core/storage/place.js";
import { CaptureSlot, InputSlot, isLoop, Slot, type SlotId } from "../../core/storage/slot.js";
import type { Region, RegionId } from "../../flow/regions.js";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { ownedPassing, type TypeId } from "../../types/rows/type-rows.js";
import { meet, relays } from "../state/arms.js";
import { addEnd, by, Entry, Reach, Reached, Touch, Way } from "../state/entries.js";
import type { Crossings } from "../effects/crossings.js";
import type { Evidence } from "../state/evidence.js";
import { landings, loanCells, positionCells, supportIn, usualIn } from "../state/inside.js";
import type { Records } from "./records.js";
import type { Comparisons } from "./demands.js";
import { UseEvidence, liveUses } from "./uses.js";
import { cuts, dependents, follows, independent, joint, lockIdentity, viaFailedLoop } from "./overlap.js";
import { Makers } from "../state/makers.js";
import type { Scopes } from "../state/scopes.js";
import { Storage } from "../state/storage.js";
import type { Suppliers } from "../effects/suppliers.js";
import { type Lending, noSupport, type SupportId, Supports } from "../state/supports.js";

// All loans of a body, and which of them an access breaks.
export class Ledger {
    readonly body: borrow<Body, course>;
    readonly evidence: borrow<Evidence, course>;
    readonly inputs: borrow<OperationInputs, course>;
    readonly scopes: borrow<Scopes, records>;
    readonly comparisons: borrow<Comparisons, records>;
    point: uint32 | null;
    observing: uint32 | null;
    uses: UseEvidence;
    readonly suppliers: borrow<Suppliers, suppliers>;
    storage: origins<Storage, course>;
    supports: Supports;
    // The cells whose loans can depend on each root: one more than the first and the last pair of root and cell, and than the
    // pair after each one. Zero ends the list.
    private firsts: Uint32Vector;
    private lasts: Uint32Vector;
    private nexts: Uint32Vector;
    private pairs: PairIndex;
    // One if the pair is in the list of its root.
    private present: Uint32Vector;
    // For each scope the pairs with a root in it and a cell that lives longer.
    private outerFirst: Uint32Vector;
    private outerLast: Uint32Vector;
    private outerNext: Uint32Vector;
    private following: IdList<Region>;
    // The cells whose loans have been broken, each once while its scope is open.
    private struck: IdList<Region>;
    private listed: Uint32Vector;
    makers: Makers;
    // One for each slot whose loan is certain: a guard, or the source of a loop. The guards, and the certain loans that the
    // current operation does not allow.
    private guards: Uint32Vector;
    // The operation that has made the loan that begins now.
    begun: uint32 | null;
    private holders: IdList<Slot>;
    unlocked: IdList<Slot>;
    // The slots that can hold a loan, those of a loop first.
    private lenders: IdList<Slot>;
    // The operation that is being looked at. A scope that ends before it in the text is over.
    private now: uint32;
    // What the current operation has cost.
    work: uint32;

    constructor(course: Course, records: Records, suppliers: Suppliers) {
        const body: borrow<Body> = course.body;
        const evidence: borrow<Evidence> = course.evidence;
        this.inputs = course.inputs;
        this.body = body;
        this.evidence = evidence;
        this.scopes = records.scopes;
        this.comparisons = records.comparisons;
        this.point = null;
        this.observing = null;
        this.uses = new UseEvidence();
        this.suppliers = suppliers;
        this.storage = new Storage(body, evidence);
        this.supports = new Supports();
        this.firsts = zeros(body.rows.slots.count());
        this.lasts = zeros(body.rows.slots.count());
        this.nexts = new Uint32Vector(0xffff_ffff);
        this.pairs = new PairIndex();
        this.present = new Uint32Vector(0xffff_ffff);
        this.outerFirst = new Uint32Vector(body.rows.scopes.count());
        this.outerLast = new Uint32Vector(body.rows.scopes.count());
        this.outerNext = new Uint32Vector(0xffff_ffff);
        this.following = new IdList<Region>();
        this.struck = new IdList<Region>();
        this.listed = new Uint32Vector(0xffff_ffff);
        this.makers = new Makers();
        this.guards = new Uint32Vector(body.rows.slots.count());
        this.holders = new IdList<Slot>();
        this.unlocked = new IdList<Slot>();
        this.lenders = new IdList<Slot>();
        this.now = 0;
        this.work = 0;
        this.begun = null;
        let others = new IdList<Slot>();
        for (let position: uint32 = 0; position < body.rows.slots.count(); position += 1) {
            const slot: Slot = body.rows.slots.at(new Id<Slot>(position));
            const bare = this.storage.bare(new Id<Slot>(position));
            const guard = !bare && slot.content.owned() && evidence.guard(slot.type);
            const source = !slot.content.owned() && isLoop(slot);
            this.guards.append(guard || source ? 1 : 0);
            if (guard) this.holders.append(new Id<Slot>(position));
            if (source) this.lenders.append(new Id<Slot>(position));
            else if (!bare) others.append(new Id<Slot>(position));
        }
        for (let position: uint32 = 0; position < others.count(); position += 1) this.lenders.append(others.at(position));
    }

    rootOf(region: RegionId): SlotId { return new Id<Slot>(this.storage.regions.at(region).root); }

    begin(this: mut<Ledger>, operation: OperationId): void {
        this.now = operation.position;
        this.work = 0;
        this.unlocked.clear();
    }

    operation(): OperationId { return new Id<OperationRow>(this.now); }

    waits(slot: SlotId): boolean { return this.suppliers.fillers.waits(slot); }

    supportOf(this: mut<Ledger>, held: Lending, cell: RegionId): SupportId { return supportIn(this.storage, this.supports, held, cell); }

    // What everything has cost since the last question.
    spent(this: mut<Ledger>): uint32 {
        const all = this.work + this.storage.work;
        this.work = 0;
        this.storage.work = 0;
        return all;
    }

    // The cells hold no loan any more.
    clear(this: mut<Ledger>, held: mut<Lending>, cells: IdList<Region>): void {
        for (let position: uint32 = 0; position < cells.count(); position += 1) this.store(held, cells.at(position), noSupport());
    }

    store(this: mut<Ledger>, held: mut<Lending>, cell: RegionId, support: SupportId): void {
        const normal = usualIn(this.storage, this.supports, cell);
        held.set(cell, support.same(normal) ? null : support);
        const count = this.supports.entryCount(support);
        for (let position: uint32 = 0; position < count; position += 1) {
            const entry = this.supports.entryAt(support, position);
            const root = this.storage.regions.at(entry.region).root;
            this.depend(root, cell);
            const through = this.supports.cells.count(entry.way.through);
            for (let step: uint32 = 0; step < through; step += 1) {
                const other = this.supports.cells.at(entry.way.through, step);
                const origin = this.storage.regions.at(other).root;
                this.depend(origin, cell);
            }
            this.work += 1 + through;
        }
    }

    // Where two paths meet.
    joined(this: mut<Ledger>, cell: RegionId, left: SupportId | null, right: SupportId | null): SupportId | null {
        const normal = usualIn(this.storage, this.supports, cell);
        const support = this.supports.union(left === null ? normal : left, right === null ? normal : right);
        return support.same(normal) ? null : support;
    }

    // Whether nothing can break or be broken when the slot as a whole is read or replaced.
    idle(slot: SlotId): boolean { return this.storage.bare(slot) && this.firsts.at(slot.position) === 0; }

    private depend(this: mut<Ledger>, root: uint32, cell: RegionId): void {
        const next = this.present.count();
        const known = this.pairs.insert(root, cell.position, next);
        if (known === null) {
            this.present.append(0);
            this.nexts.append(0);
            this.outlive(root, cell, next);
        }
        const pair = known ?? next;
        if (this.present.at(pair) !== 0) return;
        this.present.replace(pair, 1);
        this.nexts.replace(pair, 0);
        const last = this.lasts.at(root);
        if (last === 0) this.firsts.replace(root, pair + 1);
        else this.nexts.replace(last - 1, pair + 1);
        this.lasts.replace(root, pair + 1);
    }

    // The cell can still hold its loan when the scope of the root has ended.
    private outlive(this: mut<Ledger>, root: uint32, cell: RegionId, pair: uint32): void {
        const slot: Slot = this.body.rows.slots.at(new Id<Slot>(root));
        if (relays(slot)) return;
        const scope = slot.scope;
        const first = this.scopes.end(scope);
        const later = this.scopes.end(this.body.rows.slots.at(this.rootOf(cell)).scope);
        if (first === null || (later !== null && later.position <= first.position)) return;
        this.outerFirst.extend(scope.position + 1);
        this.outerLast.extend(scope.position + 1);
        this.outerNext.extend(pair + 1);
        const last = this.outerLast.at(scope.position);
        if (last === 0) this.outerFirst.replace(scope.position, pair + 1);
        else this.outerNext.replace(last - 1, pair + 1);
        this.outerLast.replace(scope.position, pair + 1);
    }

    // The slots of the scope end. That breaks the loans of them outside of it, except those in the cells of `kept`.
    part(this: mut<Ledger>, held: mut<Lending>, scope: ScopeId, kept: SetId<Region>): void {
        if (scope.position >= this.outerFirst.count()) return;
        let next = this.outerFirst.at(scope.position);
        while (next !== 0) {
            const pair = next - 1;
            next = this.outerNext.at(pair);
            this.work += 1;
            const cell = new Id<Region>(this.pairs.rightAt(pair));
            if (this.supports.cells.contains(kept, cell)) continue;
            const region = this.storage.slot(new Id<Slot>(this.pairs.leftAt(pair)));
            const at = new Reached(region, by(kept));
            this.test(held, cell, at, new Touch(true, true, false));
        }
    }

    private over(cell: RegionId): boolean {
        const slot = this.body.rows.slots.at(new Id<Slot>(this.storage.regions.at(cell).root));
        const end = this.scopes.end(slot.scope);
        return end !== null && end.position < this.now;
    }

    // Follows the steps of a place. A loan leads to everything that it can refer to.
    reach(this: mut<Ledger>, held: Lending, id: PlaceId): Reach | null {
        const place: Place = this.body.rows.places.at(id);
        const root = place.root;
        if (!is<Id<Slot>>(root)) return null;
        const slot: Slot = this.body.rows.slots.at(root);
        const start = this.storage.slot(root);
        let reach = new Reach(start, slot.type, slot.content);
        for (let position: uint32 = 0; position < place.steps.count; position += 1) {
            const step: Step = this.body.rows.steps.at(this.body.rows.pool.at(place.steps, position));
            if (is<TargetStep>(step)) this.follow(held, reach, step.type);
            else this.descend(reach, step);
        }
        return move(reach);
    }

    // What the slot is, or what the loan in it refers to.
    behind(this: mut<Ledger>, held: Lending, id: SlotId): Reach {
        const slot: Slot = this.body.rows.slots.at(id);
        const start = this.storage.slot(id);
        let reach = new Reach(start, slot.type, slot.content);
        if (!slot.content.owned()) this.follow(held, reach, slot.type);
        return move(reach);
    }

    // Any element of the list that the loan in the slot refers to.
    elements(this: mut<Ledger>, held: Lending, id: SlotId, type: TypeId): Reach {
        let reach = this.behind(held, id);
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const end = rowAt(reach.ends, position);
            const next = new Reached(this.storage.element(end.region, reach.type, null, type), end.way.seen(null));
            exchangeRow(reach.ends, position, next);
        }
        reach.type = type;
        return move(reach);
    }

    // Whether one of the places can be there after every loan.
    lasting(reach: Reach): boolean {
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            if (this.storage.stays(rowAt(reach.ends, position).region)) return true;
        }
        return false;
    }

    private descend(this: mut<Ledger>, reach: mut<Reach>, step: Step): void {
        let content = ownedPassing;
        if (is<ArmStep>(step)) this.keep(reach, step.type);
        if (is<FieldStep>(step)) content = this.evidence.field(reach.type, step.position).content;
        const direct = reach.direct();
        // An index in a part that this body has made does not count from the start of the source.
        const shifted = is<ElementStep>(step) && !reach.unchanged && this.evidence.partial(reach.type);
        // An arm is the same region as its union.
        const arm = is<ArmStep>(step) ? step.type : null;
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const end = rowAt(reach.ends, position);
            const whole = !direct && this.storage.closed(end.region);
            if (whole && (!content.owned() || arm !== null)) continue;
            const region = whole ? this.storage.inner(end.region, stepType(step)) : this.below(end.region, reach.type, step, content.owned(), shifted);
            const next = new Reached(region, end.way.seen(arm));
            exchangeRow(reach.ends, position, next);
        }
        reach.type = stepType(step);
        reach.content = content;
    }

    // Takes out the places that have no arm of this view.
    keep(reach: mut<Reach>, view: TypeId): void {
        let ends = createList<Reached>();
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const end = rowAt(reach.ends, position);
            const known = end.way.view;
            if (known === null || meet(this.evidence, known, view)) appendRow(ends, end);
        }
        const all = rowCount(ends) === rowCount(reach.ends);
        reach.ends = move(ends);
        if (all) return;
        // What is left has nothing to do with the changes of a place that was taken out.
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const end = rowAt(reach.ends, position);
            const next = new Reached(end.region, new Way(end.way.through, noMembers<Region>(), end.way.view));
            exchangeRow(reach.ends, position, next);
        }
    }

    // `owner` is the type that has the step.
    private below(this: mut<Ledger>, region: RegionId, owner: TypeId, step: Step, owned: boolean, shifted: boolean): RegionId {
        if (is<PayloadStep>(step)) return this.storage.payload(region, step.type);
        if (is<FieldStep>(step)) return this.storage.part(region, owner, step, owned);
        if (is<SharedStep>(step)) return this.storage.shared(region, step);
        if (is<ElementStep>(step)) {
            const index = step.index;
            const known = !shifted && is<Id<Constant>>(index) ? this.evidence.index(index) : null;
            return this.storage.element(region, owner, known, step.type);
        }
        // The key of an entry is apart from its value, but not from the key of another one.
        if (is<EntryStep>(step) && step.key) return this.storage.field(region, 0, step.type, true);
        return is<ArmStep>(step) ? region : this.storage.element(region, owner, null, stepType(step));
    }

    private follow(this: mut<Ledger>, held: Lending, reach: mut<Reach>, type: TypeId): void {
        let ends = createList<Reached>();
        reach.unchanged = true;
        reach.type = type;
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const end: Reached = rowAt(reach.ends, position);
            this.following.clear();
            loanCells(this.storage, end.region, this.following);
            for (let next: uint32 = 0; next < this.following.count(); next += 1) {
                const cell = this.following.at(next);
                this.cross(held, reach, end, cell, ends);
            }
        }
        reach.ends = move(ends);
        reach.content = ownedPassing;
    }

    // Goes through the loan in this cell, which is in the place. The type of `reach` is the one behind it.
    private cross(this: mut<Ledger>, held: Lending, reach: mut<Reach>, place: Reached, cell: RegionId, ends: mut<List<Reached>>): void {
        const type = reach.type;
        const support = this.supportOf(held, cell);
        const used = this.supports.cells.add(place.way.through, cell);
        const needs = this.supports.cells.add(place.way.needs, cell);
        appendRow(reach.crossed, new Reached(place.region, by(used)));
        const count = this.supports.entryCount(support);
        this.work += 1 + count;
        const given = this.evidence.partial(type) ? this.storage.target(cell) : null;
        for (let next: uint32 = 0; next < count; next += 1) {
            const entry = this.supports.entryAt(support, next);
            if (given !== null && !entry.region.same(given)) reach.unchanged = false;
            const places = landings(this.storage, this.supports, held, entry, type);
            for (let at: uint32 = 0; at < rowCount(places); at += 1) {
                const row: Reached = rowAt(places, at);
                const separate = independent(entry);
                const relay = separate && !isLoop(this.body.rows.slots.at(this.rootOf(cell)));
                const all = this.supports.cells.union(relay ? place.way.through : used, row.way.through);
                const needed = this.supports.cells.union(separate ? place.way.needs : needs, row.way.needs);
                addEnd(ends, new Reached(row.region, new Way(all, needed, row.way.view)));
            }
        }
    }

    // Breaks the loans that do not allow this access.
    strike(this: mut<Ledger>, held: mut<Lending>, at: Reached, touch: Touch): void {
        const root = this.storage.regions.at(at.region).root;
        let next = this.firsts.at(root);
        let before: uint32 = 0;
        while (next !== 0) {
            const pair: uint32 = next - 1;
            next = this.nexts.at(pair);
            this.work += 1;
            const cell = new Id<Region>(this.pairs.rightAt(pair));
            if (this.over(cell)) {
                this.present.replace(pair, 0);
                if (before === 0) this.firsts.replace(root, next);
                else this.nexts.replace(before - 1, next);
                if (next === 0) this.lasts.replace(root, before);
                continue;
            }
            before = pair + 1;
            if (!this.supports.cells.contains(at.way.through, cell)) this.test(held, cell, at, touch);
        }
    }

    private test(this: mut<Ledger>, held: mut<Lending>, cell: RegionId, at: Reached, touch: Touch): void {
        if (!touch.changes && this.waits(this.rootOf(cell))) return;
        const support = held.get(cell);
        if (support === null) return;
        const count = this.supports.entryCount(support);
        this.work += count;
        const root = this.rootOf(cell);
        const by = this.breaker(root);
        let conflicts = new IdList<Entry>();
        for (let position: uint32 = 0; position < count; position += 1) {
            const entry = this.supports.entryAt(support, position);
            if (!cuts(this, cell, entry, at.region, touch) || !joint(this, held, at, cell, entry)) continue;
            if (follows(this, held, cell, support)) return;
            if (this.guards.at(root.position) !== 0) {
                this.unlocked.append(root);
                return;
            }
            // An item can carry an independent read through the loop
            // without needing the source as a continuing parent.
            if (viaFailedLoop(this, entry)) continue;
            conflicts.append(this.supports.entryId(support, position));
            this.makers.broken(cell, by, entry);
        }
        if (conflicts.count() === 0) return;
        const changed = this.supports.conflicts(support, conflicts, new Id<OperationRow>(by));
        held.set(cell, changed);
        this.list(cell);
        this.inherit(held, cell, new Id<OperationRow>(by));
    }

    // A way includes all required ancestors. Damage reaches each dependent
    // grant in this state, before a join can replace it on just one arm.
    private inherit(this: mut<Ledger>, held: mut<Lending>, parent: RegionId, by: OperationId): void {
        let next = this.firsts.at(this.rootOf(parent).position);
        while (next !== 0) {
            const pair = next - 1;
            next = this.nexts.at(pair);
            const cell = new Id<Region>(this.pairs.rightAt(pair));
            this.work += 1;
            const id = held.get(cell);
            if (id === null || parent.same(cell) || this.over(cell)) continue;
            const lost = dependents(this, id, parent);
            if (lost.count() === 0) continue;
            const changed = this.supports.conflicts(id, lost, by);
            held.set(cell, changed);
            this.list(cell);
        }
    }

    // A loan that begins breaks the others as if it had not waited. One that was made after it is broken now.
    private breaker(slot: SlotId): uint32 {
        const begun = this.begun;
        if (begun === null) return this.now;
        const filled = this.scopes.filler(slot);
        return filled !== null && filled.position > begun ? this.now : begun;
    }

    // The loan in the slot has waited since `by`. From now on what it refers to can change, and the loans on the way with it.
    start(this: mut<Ledger>, held: mut<Lending>, slot: SlotId, by: OperationId): void {
        const reach = this.behind(held, slot);
        const start = this.storage.slot(slot);
        const own = this.storage.cell(start);
        this.begun = by.position;
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const end = rowAt(reach.ends, position);
            for (let step: uint32 = 0; step < this.supports.cells.count(end.way.through); step += 1) {
                const cell = this.supports.cells.at(end.way.through, step);
                if (!cell.same(own)) this.strike(held, new Reached(cell, end.way), new Touch(true, false, false));
            }
            this.strike(held, end, new Touch(true, true, false));
        }
        this.begun = null;
    }

    // A caller loan needs a retention guarantee. A direct projection of a
    // frame owner keeps its identity through the saved place and its indices.
    private supported(this: mut<Ledger>, slot: SlotId, id: Id<Entry>, crossings: mut<Crossings>): boolean {
        const entry = this.supports.entry(id);
        const root = this.rootOf(entry.region);
        const owner: Slot = this.body.rows.slots.at(root);
        if (!owner.content.owned() || is<CaptureSlot>(owner.role) || this.evidence.guard(owner.type)) return false;
        if (!this.storage.behind(entry.region)) return true;
        const role = owner.role;
        if (!is<InputSlot>(role)) return false;
        const point = this.point;
        if (point !== null) crossings.add(slot, this.operation(), role.position, point, id);
        return true;
    }

    // A mixed support can keep one grant across the wait and lose another.
    // The later use or end decides which losses are observable.
    private crossing(this: mut<Ledger>, held: mut<Lending>, slot: SlotId, cell: RegionId, crossings: mut<Crossings>): void {
        const support = this.supportOf(held, cell);
        const count = this.supports.entryCount(support);
        this.work += 1 + count;
        const certain = this.guards.at(slot.position) !== 0;
        const guard = certain && this.body.rows.slots.at(slot).content.owned();
        let lost = new IdList<Entry>();
        for (let i: uint32 = 0; i < count; i += 1) {
            const id = this.supports.entryId(support, i);
            const entry = this.supports.entry(id);
            if (entry.status.cut !== null || (!guard && this.supported(slot, id, crossings))) continue;
            if (!certain && viaFailedLoop(this, entry)) continue;
            lost.append(id);
        }
        if (lost.count() === 0) return;
        if (certain) {
            this.unlocked.append(slot);
            return;
        }
        const by = this.operation();
        const cut = this.supports.conflicts(support, lost, by);
        this.store(held, cell, cut);
        this.list(cell);
        this.inherit(held, cell, by);
    }

    suspend(this: mut<Ledger>, held: mut<Lending>, crossings: mut<Crossings>): void {
        for (let position: uint32 = 0; position < this.lenders.count(); position += 1) {
            const slot = this.lenders.at(position);
            const end = this.scopes.end(this.body.rows.slots.at(slot).scope);
            this.work += 1;
            if (end !== null && end.position < this.now) continue;
            this.storage.ofSlot(slot);
            let next = this.storage.first(slot.position);
            while (next !== null) {
                const cell: RegionId = next;
                next = this.storage.after(cell);
                liveUses(this, held, slot, cell);
                this.crossing(held, slot, cell, crossings);
            }
        }
    }

    // The guard that surely holds the lock already which this one takes. Null if there is none, or if it is not sure.
    locked(this: mut<Ledger>, held: Lending, taken: SlotId): SlotId | null {
        const region = this.mutex(held, taken);
        if (region === null || this.guards.at(taken.position) === 0) return null;
        for (let position: uint32 = 0; position < this.holders.count(); position += 1) {
            const other = this.holders.at(position);
            this.work += 1;
            if (other.same(taken)) continue;
            const same = this.mutex(held, other);
            if (same !== null && same.same(region)) return other;
        }
        return null;
    }

    // The one mutex that a guard has locked.
    private mutex(this: mut<Ledger>, held: Lending, guard: SlotId): RegionId | null {
        const cells = this.storage.ofSlot(guard);
        if (cells.count() !== 1) return null;
        const support = this.supportOf(held, cells.at(0));
        if (this.supports.entryCount(support) !== 1) return null;
        const entry = this.supports.entryAt(support, 0);
        return this.storage.exact(entry.region) ? lockIdentity(this, held, entry) : null;
    }

    // The cells of the loans that the release of a value uses. A function or an interface value knows it only by itself.
    cleaned(this: mut<Ledger>, held: Lending, region: RegionId, type: TypeId): IdList<Region> {
        let result = new IdList<Region>();
        for (let position: uint32 = 0; position < this.evidence.loanCount(type); position += 1) {
            const loan = this.evidence.loan(type, position);
            if (!loan.cleanup && !loan.access.owned()) continue;
            const cells = positionCells(this.storage, region, type, position);
            for (let next: uint32 = 0; next < cells.count(); next += 1) {
                const support = this.supportOf(held, cells.at(next));
                if (loan.cleanup || this.supports.cleans(support)) result.append(cells.at(next));
            }
        }
        return move(result);
    }

    private list(this: mut<Ledger>, cell: RegionId): void {
        while (this.listed.count() <= cell.position) this.listed.append(0);
        if (this.listed.at(cell.position) !== 0) return;
        this.listed.replace(cell.position, 1);
        this.struck.append(cell);
    }

    // Whether an operation has broken any loan that is still there.
    damaged(this: mut<Ledger>, held: Lending): boolean {
        let found = false;
        let kept: uint32 = 0;
        const count = this.struck.count();
        this.work += count;
        for (let position: uint32 = 0; position < count; position += 1) {
            const cell = this.struck.at(position);
            if (this.over(cell)) {
                this.listed.replace(cell.position, 0);
                continue;
            }
            this.struck.replace(kept, cell);
            kept += 1;
            const support = held.get(cell);
            if (support !== null && this.supports.at(support).broken()) found = true;
        }
        while (this.struck.count() > kept) this.struck.pop();
        return found;
    }
}
