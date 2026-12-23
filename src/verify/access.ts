import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { noMembers, type SetId } from "../base/id-sets.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector, zeros } from "../base/uint32-vector.js";
import type { Body } from "../core/body.js";
import type { Constant } from "../core/constant.js";
import type { ScopeId } from "../core/marks.js";
import type { OperationId, OperationRow } from "../core/operation.js";
import { ArmStep, ElementStep, EntryStep, FieldStep, PayloadStep, type Place, type PlaceId, SharedStep, type Step, stepType, TargetStep } from "../core/place.js";
import { InputSlot, isLoop, Slot, type SlotId } from "../core/slot.js";
import type { Facts } from "../flow/facts.js";
import type { Region, RegionId } from "../flow/regions.js";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, exchangeRow, type List, rowAt, rowCount } from "../platform/list.js";
import { ownedPassing, type PassingMode, type TypeId } from "../types/type-rows.js";
import { meet, relays } from "./arms.js";
import { Access, by, Entry, Reached, Way } from "./entries.js";
import type { Crossings } from "./crossings.js";
import type { Evidence } from "./evidence.js";
import type { Scopes } from "./scopes.js";
import { Storage } from "./storage.js";
import type { Suppliers } from "./suppliers.js";
import { noSupport, type Support, type SupportId, Supports } from "./supports.js";

export type Lending = Facts<Region, Support>;

export class Reach {
    ends: List<Reached>;
    // The loans on the way, each at its own place.
    crossed: List<Reached>;
    type: TypeId;
    // Whether the place is a loan itself.
    content: PassingMode;
    // It is in an object that is shared and can outlive every loan.
    persists: boolean;
    // The last loan on the way is as the caller has given it.
    unchanged: boolean;

    constructor(start: RegionId, type: TypeId, content: PassingMode) {
        this.ends = createList<Reached>();
        this.crossed = createList<Reached>();
        this.type = type;
        this.content = content;
        this.persists = false;
        this.unchanged = true;
        appendRow(this.ends, new Reached(start, by(noMembers<Region>())));
    }

    direct(): boolean { return rowCount(this.crossed) === 0; }
}

// All loans of a body, and which of them an access breaks.
export class Ledger {
    readonly body: borrow<Body, body>;
    readonly evidence: borrow<Evidence, evidence>;
    readonly scopes: borrow<Scopes, scopes>;
    private readonly suppliers: borrow<Suppliers, suppliers>;
    storage: origins<Storage, body | evidence>;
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
    private outer: List<Uint32Vector>;
    // The cells whose loans have been broken, each once while its scope is open.
    private struck: IdList<Region>;
    private listed: Uint32Vector;
    // The region of the loan that an operation has broken in a cell, and what made the loan of a region in a cell.
    private cuts: PairIndex;
    private makers: PairIndex;
    // One for each slot whose loan is certain: a guard, or the source of a loop. The guards, and the certain loans that the
    // current operation does not allow.
    private guards: Uint32Vector;
    private holders: IdList<Slot>;
    unlocked: IdList<Slot>;
    // The slots that can hold a loan.
    private lenders: IdList<Slot>;
    // The operation that is being looked at. A scope that ends before it in the text is over.
    private now: uint32;
    // What the current operation has cost.
    work: uint32;

    constructor(body: Body, evidence: Evidence, scopes: Scopes, suppliers: Suppliers) {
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
        this.outer = createList<Uint32Vector>();
        for (let scope: uint32 = 0; scope < body.rows.scopes.count(); scope += 1) appendRow(this.outer, new Uint32Vector(0xffff_ffff));
        this.struck = new IdList<Region>();
        this.listed = new Uint32Vector(0xffff_ffff);
        this.cuts = new PairIndex();
        this.makers = new PairIndex();
        this.guards = new Uint32Vector(body.rows.slots.count());
        this.holders = new IdList<Slot>();
        this.unlocked = new IdList<Slot>();
        this.lenders = new IdList<Slot>();
        this.now = 0;
        this.work = 0;
        for (let position: uint32 = 0; position < body.rows.slots.count(); position += 1) {
            const slot: Slot = body.rows.slots.at(new Id<Slot>(position));
            const bare = this.storage.bare(new Id<Slot>(position));
            const guard = !bare && slot.content.owned() && evidence.guard(slot.type);
            const source = !slot.content.owned() && isLoop(slot);
            this.guards.append(guard || source ? 1 : 0);
            if (guard) this.holders.append(new Id<Slot>(position));
            if (!bare) this.lenders.append(new Id<Slot>(position));
        }
    }

    rootOf(region: RegionId): SlotId { return new Id<Slot>(this.storage.regions.at(region).root); }

    begin(this: mut<Ledger>, operation: OperationId): void {
        this.now = operation.position;
        this.work = 0;
        this.unlocked.clear();
    }

    // Without a row a cell has what the caller has put there, or nothing.
    private usual(this: mut<Ledger>, cell: RegionId): SupportId {
        if (!this.storage.given(this.storage.regions.at(cell).root)) return noSupport();
        const changes = this.storage.lends(cell);
        const target = this.storage.target(cell);
        return this.supports.withEntry(noSupport(), new Entry(target, new Access(changes, false, false), by(noMembers<Region>())));
    }

    supportOf(this: mut<Ledger>, held: Lending, cell: RegionId): SupportId {
        const row = held.get(cell);
        return row === null ? this.usual(cell) : row;
    }

    // The cells hold no loan any more.
    clear(this: mut<Ledger>, held: mut<Lending>, cells: IdList<Region>): void {
        for (let position: uint32 = 0; position < cells.count(); position += 1) this.store(held, cells.at(position), noSupport());
    }

    store(this: mut<Ledger>, held: mut<Lending>, cell: RegionId, support: SupportId): void {
        const normal = this.usual(cell);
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
        const normal = this.usual(cell);
        const support = this.supports.union(left === null ? normal : left, right === null ? normal : right);
        return support.same(normal) ? null : support;
    }

    // The cells that can hold a loan of something in the slot with this root.
    dependents(root: uint32): IdList<Region> {
        let cells = new IdList<Region>();
        for (let next = this.firsts.at(root); next !== 0; next = this.nexts.at(next - 1)) cells.append(new Id<Region>(this.pairs.rightAt(next - 1)));
        return move(cells);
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
        let list: mut<Uint32Vector> = editRow(this.outer, scope.position);
        list.append(pair);
    }

    // The slots of the scope end. That breaks the loans of them outside of it, except those in the cells of `kept`.
    part(this: mut<Ledger>, held: mut<Lending>, scope: ScopeId, kept: SetId<Region>): void {
        const count = rowAt(this.outer, scope.position).count();
        for (let position: uint32 = 0; position < count; position += 1) {
            const pair = rowAt(this.outer, scope.position).at(position);
            const cell = new Id<Region>(this.pairs.rightAt(pair));
            if (this.supports.cells.contains(kept, cell)) continue;
            const region = this.storage.slot(new Id<Slot>(this.pairs.leftAt(pair)));
            const at = new Reached(region, by(kept));
            this.test(held, cell, at, true, true);
        }
        this.work += count;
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
            if (this.persists(end.region)) reach.persists = true;
            const next = new Reached(this.storage.element(end.region, null, type), end.way.seen(null));
            exchangeRow(reach.ends, position, next);
        }
        reach.type = type;
        return move(reach);
    }

    // Whether the region is a part of an object that is shared and can outlive every loan.
    private persists(region: RegionId): boolean {
        let at = this.storage.regions.at(region);
        while (!at.refers()) {
            const parent = at.parent;
            if (parent === null) return false;
            const type = this.storage.typeOf(parent);
            if (type !== null && (this.evidence.reference(type) || this.evidence.guard(type))) return true;
            at = this.storage.regions.at(parent);
        }
        return false;
    }

    // Whether a member with this field is a class with shared objects.
    private referred(step: SharedStep): boolean {
        for (let position: uint32 = 0; position < step.fields.count; position += 1) {
            const row = this.body.rows.members.at(this.body.rows.pool.at(step.fields, position));
            if (this.evidence.reference(row.member)) return true;
        }
        return false;
    }

    private descend(this: mut<Ledger>, reach: mut<Reach>, step: Step): void {
        let content = ownedPassing;
        if (is<ArmStep>(step)) this.keep(reach, step.type);
        if (is<FieldStep>(step)) {
            content = this.evidence.field(reach.type, step.position).content;
            if (this.evidence.reference(reach.type)) reach.persists = true;
        }
        // Another owner, or another task, can read what is inside.
        if (is<PayloadStep>(step) || (is<SharedStep>(step) && this.referred(step))) reach.persists = true;
        const direct = reach.direct();
        // An index in a part that this body has made does not count from the start of the source.
        const shifted = is<ElementStep>(step) && !reach.unchanged && this.evidence.partial(reach.type);
        // An arm is the same region as its union.
        const arm = is<ArmStep>(step) ? step.type : null;
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const end = rowAt(reach.ends, position);
            if (!direct && this.storage.closed(end.region)) continue;
            const next = new Reached(this.below(end.region, reach.type, step, content.owned(), shifted), end.way.seen(arm));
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
            return this.storage.element(region, known, step.type);
        }
        // The key of an entry is apart from its value, but not from the key of another one.
        if (is<EntryStep>(step) && step.key) return this.storage.field(region, 0, step.type, true);
        return is<ArmStep>(step) ? region : this.storage.element(region, null, stepType(step));
    }

    private follow(this: mut<Ledger>, held: Lending, reach: mut<Reach>, type: TypeId): void {
        let ends = createList<Reached>();
        reach.unchanged = true;
        const partial = this.evidence.partial(type);
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const end = rowAt(reach.ends, position);
            const cell = this.storage.cell(end.region);
            const given = partial ? this.storage.target(cell) : null;
            const support = this.supportOf(held, cell);
            const used = this.supports.cells.add(end.way.through, cell);
            const needs = this.supports.cells.add(end.way.needs, cell);
            appendRow(reach.crossed, new Reached(end.region, by(used)));
            const count = this.supports.entryCount(support);
            for (let next: uint32 = 0; next < count; next += 1) {
                const entry = this.supports.entryAt(support, next);
                this.storage.know(entry.region, type);
                if (given !== null && !entry.region.same(given)) reach.unchanged = false;
                const all = this.supports.cells.union(used, entry.way.through);
                const needed = this.supports.cells.union(needs, entry.way.needs);
                add(ends, new Reached(entry.region, new Way(all, needed, entry.way.view)));
            }
            this.work += 1 + count;
        }
        reach.ends = move(ends);
        reach.type = type;
        reach.content = ownedPassing;
    }

    // Breaks the loans that do not allow this access. `whole` is false if only the loan in this place is read.
    strike(this: mut<Ledger>, held: mut<Lending>, at: Reached, changes: boolean, whole: boolean): void {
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
            if (!this.supports.cells.contains(at.way.through, cell)) this.test(held, cell, at, changes, whole);
        }
    }

    private test(this: mut<Ledger>, held: mut<Lending>, cell: RegionId, at: Reached, changes: boolean, whole: boolean): void {
        const support = held.get(cell);
        if (support === null || this.supports.at(support).broken()) return;
        const count = this.supports.entryCount(support);
        this.work += count;
        for (let position: uint32 = 0; position < count; position += 1) {
            const entry = this.supports.entryAt(support, position);
            if (entry.access.pins ? !changes || !whole : !changes && !entry.access.changes) continue;
            // A change inside of a held place does not touch it.
            if (entry.access.pins && this.storage.regions.at(at.region).depth > this.storage.regions.at(entry.region).depth) continue;
            if (!this.storage.regions.overlaps(entry.region, at.region) && !(whole && this.passes(entry, at.region))) continue;
            // The finding about the loop says it.
            if (this.follows(support)) return;
            const root = this.rootOf(cell);
            if (this.guards.at(root.position) !== 0) {
                this.unlocked.append(root);
                return;
            }
            held.set(cell, this.supports.brokenBy(support, new Id<OperationRow>(this.now)));
            this.cuts.insert(cell.position, this.now, entry.region.position);
            this.list(cell);
            return;
        }
    }

    // Whether the loan came from the source of a loop that the current operation does not allow.
    private follows(this: mut<Ledger>, support: SupportId): boolean {
        for (let position: uint32 = 0; position < this.unlocked.count(); position += 1) {
            const cells = this.storage.ofSlot(this.unlocked.at(position));
            const needs = this.supports.needs(support);
            if (cells.count() === 1 && this.supports.cells.contains(needs, cells.at(0))) return true;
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

    private cross(support: SupportId, slot: SlotId, crossings: mut<Crossings>): void {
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
                    this.cross(support, slot, crossings);
                    continue;
                }
                if (this.framed(held, slot)) continue;
                if (this.follows(support)) continue;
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

    // One arm of a choice stores its loan in the cell. The arm can be a choice again: `source` is its cell.
    made(this: mut<Ledger>, cell: RegionId, support: SupportId, source: RegionId, by: OperationId): void {
        for (let position: uint32 = 0; position < this.supports.entryCount(support); position += 1) {
            const region = this.supports.entryAt(support, position).region.position;
            const inner = this.makers.lookup(source.position, region);
            this.makers.insert(cell.position, region, inner === null ? by.position : inner);
        }
    }

    // What made the loan that the operation has broken. Null if the cell has only one source.
    maker(cell: RegionId, broken: OperationId): OperationId | null {
        const region = this.cuts.lookup(cell.position, broken.position);
        if (region === null) return null;
        const by = this.makers.lookup(cell.position, region);
        return by === null ? null : new Id<OperationRow>(by);
    }

    // The cells of the loans that the release of a value uses. A function or an interface value knows it only by itself.
    cleaned(this: mut<Ledger>, held: Lending, region: RegionId, type: TypeId): IdList<Region> {
        let result = new IdList<Region>();
        for (let position: uint32 = 0; position < this.evidence.loanCount(type); position += 1) {
            const loan = this.evidence.loan(type, position);
            if (!loan.cleanup && !loan.access.owned()) continue;
            const cell = this.storage.position(region, type, position);
            const support = this.supportOf(held, cell);
            if (loan.cleanup || this.supports.cleans(support)) result.append(cell);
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
