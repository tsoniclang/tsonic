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
import { ArmStep, ElementStep, EntryStep, FieldStep, type Place, type PlaceId, SharedStep, type Step, stepType, TargetStep } from "../../core/storage/place.js";
import { InputSlot, isLoop, Slot, type SlotId } from "../../core/storage/slot.js";
import type { Region, RegionId, Regions } from "../../flow/regions.js";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { ownedPassing, type PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import { meet, relays } from "../state/arms.js";
import { by, Entry, Reached, Touch, Way } from "../state/entries.js";
import type { Crossings } from "../effects/crossings.js";
import type { Evidence } from "../state/evidence.js";
import { landings, loanCells, positionCells, supportIn, usualIn } from "../state/inside.js";
import { Makers } from "../state/makers.js";
import type { Scopes } from "../state/scopes.js";
import { Storage } from "../state/storage.js";
import type { Suppliers } from "../effects/suppliers.js";
import { type Lending, noSupport, type SupportId, Supports } from "../state/supports.js";

export class Reach {
    ends: List<Reached>;
    // The loans on the way, each at its own place.
    crossed: List<Reached>;
    type: TypeId;
    // Whether the place is a loan itself.
    content: PassingMode;
    // The last loan on the way is as the caller has given it.
    unchanged: boolean;

    constructor(start: RegionId, type: TypeId, content: PassingMode) {
        this.ends = createList<Reached>();
        this.crossed = createList<Reached>();
        this.type = type;
        this.content = content;
        this.unchanged = true;
        appendRow(this.ends, new Reached(start, by(noMembers<Region>())));
    }

    direct(): boolean { return rowCount(this.crossed) === 0; }
}

// All loans of a body, and which of them an access breaks.
export class Ledger {
    readonly body: borrow<Body, course>;
    readonly evidence: borrow<Evidence, course>;
    readonly inputs: borrow<OperationInputs, course>;
    readonly scopes: borrow<Scopes, scopes>;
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
    private begun: uint32 | null;
    private holders: IdList<Slot>;
    unlocked: IdList<Slot>;
    // The slots that can hold a loan, those of a loop first.
    private lenders: IdList<Slot>;
    // The operation that is being looked at. A scope that ends before it in the text is over.
    private now: uint32;
    // What the current operation has cost.
    work: uint32;

    constructor(course: Course, scopes: Scopes, suppliers: Suppliers) {
        const body: borrow<Body> = course.body;
        const evidence: borrow<Evidence> = course.evidence;
        this.inputs = course.inputs;
        this.body = body;
        this.evidence = evidence;
        this.scopes = scopes;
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
                const all = this.supports.cells.union(used, row.way.through);
                const needed = this.supports.cells.union(needs, row.way.needs);
                add(ends, new Reached(row.region, new Way(all, needed, row.way.view)));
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
        if (support === null || this.supports.at(support).broken()) return;
        const count = this.supports.entryCount(support);
        this.work += count;
        for (let position: uint32 = 0; position < count; position += 1) {
            const entry = this.supports.entryAt(support, position);
            if (!this.ends(entry, at.region, touch)) continue;
            // The finding about the loop says it.
            if (this.follows(held, cell, support)) return;
            const root = this.rootOf(cell);
            if (this.guards.at(root.position) !== 0) {
                this.unlocked.append(root);
                return;
            }
            const by = this.breaker(root);
            held.set(cell, this.supports.brokenBy(support, new Id<OperationRow>(by)));
            this.makers.broken(cell, by, entry.region);
            this.list(cell);
            return;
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

    // Whether the loan does not allow this. A change inside of a place does not touch who holds it or only looks for it, but
    // a change of a loan on the way to it does.
    private ends(entry: Entry, region: RegionId, touch: Touch): boolean {
        const regions: borrow<Regions> = this.storage.regions;
        if (entry.access.pins) return touch.changes && touch.whole && (regions.reaches(entry.region, region) || this.passes(entry, region));
        if (touch.shallow) return entry.access.changes && regions.reaches(region, entry.region);
        if (!touch.changes && !entry.access.changes) return false;
        return regions.overlaps(entry.region, region) || (touch.whole && this.passes(entry, region));
    }

    // Whether the loan in the cell came from the source of a loop that the current operation does not allow, or the source from it.
    private follows(this: mut<Ledger>, held: Lending, cell: RegionId, support: SupportId): boolean {
        for (let position: uint32 = 0; position < this.unlocked.count(); position += 1) {
            const cells = this.storage.ofSlot(this.unlocked.at(position));
            if (cells.count() !== 1) continue;
            const source = this.supports.needs(held.get(cells.at(0)) ?? noSupport());
            const needs = this.supports.needs(support);
            if (this.supports.cells.contains(source, cell) || this.supports.cells.contains(needs, cells.at(0))) return true;
        }
        return false;
    }

    // Whether everything that the loan depends on came inside of an owned input. The frame of the body does not matter to it.
    private carried(support: SupportId): boolean {
        for (let position: uint32 = 0; position < this.supports.entryCount(support); position += 1) {
            const region = this.supports.entryAt(support, position).region;
            const slot: Slot = this.body.rows.slots.at(this.rootOf(region));
            if (!is<InputSlot>(slot.role) || !slot.content.owned() || !this.storage.behind(region)) return false;
        }
        return true;
    }

    private note(support: SupportId, slot: SlotId, crossings: mut<Crossings>): void {
        for (let position: uint32 = 0; position < this.supports.entryCount(support); position += 1) {
            const region = this.supports.entryAt(support, position).region;
            const role = this.body.rows.slots.at(this.rootOf(region)).role;
            if (!is<InputSlot>(role)) throw new Error("Expected an input");
            crossings.add(slot, new Id<OperationRow>(this.now), role.position);
        }
    }

    // Whether the loan in this cell is one of a temporary in which there is no loan.
    private framed(this: mut<Ledger>, held: Lending, slot: SlotId): boolean {
        const temporary = this.body.rows.slots.at(slot).content.owned() ? null : this.suppliers.temporary(slot);
        if (temporary === null) return false;
        const cells = this.storage.ofSlot(temporary);
        this.work += cells.count();
        for (let position: uint32 = 0; position < cells.count(); position += 1) {
            const inside = this.supportOf(held, cells.at(position));
            if (this.supports.entryCount(inside) !== 0) return false;
        }
        return true;
    }

    // The frame of a body that waits can move to another place. That breaks every loan of something in it, and every loan that
    // came with a parameter. One that came inside of an owned input stays, and is noted.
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
                const support = this.supportOf(held, cell);
                this.work += 1 + this.supports.entryCount(support);
                if (this.supports.at(support).broken()) continue;
                if (this.carried(support)) {
                    this.note(support, slot, crossings);
                    continue;
                }
                if (this.framed(held, slot) || this.suppliers.lasts(slot) || this.follows(held, cell, support)) continue;
                if (isLoop(this.body.rows.slots.at(slot))) {
                    this.unlocked.append(slot);
                    continue;
                }
                const cut = this.supports.brokenBy(support, new Id<OperationRow>(this.now));
                this.store(held, cell, cut);
                this.list(cell);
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
        const region = this.supports.entryAt(support, 0).region;
        return this.storage.exact(region) ? region : null;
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

    // Whether the loan was made through a loan in this place.
    private passes(entry: Entry, region: RegionId): boolean {
        const count = this.supports.cells.count(entry.way.through);
        for (let position: uint32 = 0; position < count; position += 1) {
            if (this.storage.regions.overlaps(this.supports.cells.at(entry.way.through, position), region)) return true;
        }
        return false;
    }
}

function add(ends: mut<List<Reached>>, row: Reached): void {
    for (let position: uint32 = 0; position < rowCount(ends); position += 1) {
        if (rowAt(ends, position).same(row)) return;
    }
    appendRow(ends, row);
}
