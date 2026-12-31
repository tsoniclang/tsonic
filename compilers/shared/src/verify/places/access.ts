import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { noMembers } from "../../base/identity/sets.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import type { OperationInputs } from "../../core/bodies/inputs.js";
import type { Course } from "../effects/course.js";
import type { Constant } from "../../core/storage/constant.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import {
    ArmStep,
    ElementStep,
    FieldStep,
    type Place,
    type PlaceId,
    SharedStep,
    type Step,
    stepType,
    TargetStep,
} from "../../core/storage/place.js";
import { isLoop, Slot, type SlotId } from "../../core/storage/slot.js";
import type { Region, RegionId } from "../../flow/regions.js";
import { type borrow, is, move, type mut, type origins, type uint32 } from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { ownedPassing, type TypeId } from "../../types/rows/type-rows.js";
import { meet, relays } from "../state/arms.js";
import { addEnd, by, Entry, Reach, Reached, Way } from "../state/entries.js";
import type { Evidence } from "../state/evidence.js";
import { landings, loanCells, positionCells, supportIn, usualIn } from "../state/inside.js";
import type { Records } from "./records.js";
import type { Comparisons } from "./demands.js";
import { UseEvidence } from "./chains.js";
import { Makers } from "../state/makers.js";
import type { Scopes } from "../state/scopes.js";
import { Storage } from "../state/storage.js";
import type { Suppliers } from "../effects/suppliers.js";
import { type Lending, noSupport, type SupportId, Supports } from "../state/supports.js";

// Reading through a reader continues to depend on its backing and on any
// exclusive parents of that reader. It need not keep the reader's own cell.
export function independent(entry: Entry): boolean {
    return !entry.access.changes && !entry.access.pins && !entry.access.cleans;
}

// All loans of a body, and which of them an access breaks.
export class Ledger {
    readonly body: borrow<Body, course>;
    readonly evidence: borrow<Evidence, course>;
    readonly inputs: borrow<OperationInputs, course>;
    readonly records: borrow<Records, records>;
    readonly scopes: borrow<Scopes, records>;
    readonly comparisons: borrow<Comparisons, records>;
    point: uint32 | null;
    observing: uint32 | null;
    brokenFields: PairIndex;
    uses: UseEvidence;
    readonly suppliers: borrow<Suppliers, suppliers>;
    storage: origins<Storage, course>;
    supports: Supports;
    // The cells whose loans can depend on each root: one more than the first and the last pair of root and cell, and than the
    // pair after each one. Zero ends the list.
    firsts: Uint32Vector;
    lasts: Uint32Vector;
    nexts: Uint32Vector;
    pairs: PairIndex;
    // One if the pair is in the list of its root.
    present: Uint32Vector;
    // For each scope the pairs with a root in it and a cell that lives longer.
    outerFirst: Uint32Vector;
    private outerLast: Uint32Vector;
    outerNext: Uint32Vector;
    private following: IdList<Region>;
    // The cells whose loans have been broken, each once while its scope is open.
    private struck: IdList<Region>;
    private listed: Uint32Vector;
    makers: Makers;
    // A loop reads its source again on the next iteration.
    loopSources: Uint32Vector;
    // The operation that has made the loan that begins now.
    begun: uint32 | null;
    unlocked: IdList<Slot>;
    // The slots that can hold a loan, those of a loop first.
    lenders: IdList<Slot>;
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
        this.records = records;
        this.scopes = records.scopes;
        this.comparisons = records.comparisons;
        this.point = null;
        this.observing = null;
        this.brokenFields = new PairIndex();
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
        this.loopSources = new Uint32Vector(body.rows.slots.count());
        this.unlocked = new IdList<Slot>();
        this.lenders = new IdList<Slot>();
        this.now = 0;
        this.work = 0;
        this.begun = null;
        let others = new IdList<Slot>();
        for (let position: uint32 = 0; position < body.rows.slots.count(); position += 1) {
            const slot: Slot = body.rows.slots.at(new Id<Slot>(position));
            const bare = this.storage.bare(new Id<Slot>(position));
            const source = !slot.content.owned() && isLoop(slot);
            this.loopSources.append(source ? 1 : 0);
            if (source) {
                this.lenders.append(new Id<Slot>(position));
            } else if (!bare) {
                others.append(new Id<Slot>(position));
            }
        }
        for (let position: uint32 = 0; position < others.count(); position += 1) {
            this.lenders.append(others.at(position));
        }
    }

    rootOf(region: RegionId): SlotId {
        return new Id<Slot>(this.storage.regions.at(region).root);
    }

    begin(this: mut<Ledger>, operation: OperationId): void {
        this.now = operation.position;
        this.work = 0;
        this.unlocked.clear();
    }

    operation(): OperationId {
        return new Id<OperationRow>(this.now);
    }

    waits(slot: SlotId): boolean {
        return this.suppliers.fillers.waits(slot);
    }

    supportOf(this: mut<Ledger>, held: Lending, cell: RegionId): SupportId {
        return supportIn(this.storage, this.supports, held, cell);
    }

    // What everything has cost since the last question.
    spent(this: mut<Ledger>): uint32 {
        const all = this.work + this.storage.work;
        this.work = 0;
        this.storage.work = 0;
        return all;
    }

    // The cells hold no loan any more.
    clear(this: mut<Ledger>, held: mut<Lending>, cells: IdList<Region>): void {
        for (let position: uint32 = 0; position < cells.count(); position += 1) {
            this.store(held, cells.at(position), noSupport());
        }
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
    idle(slot: SlotId): boolean {
        return this.storage.bare(slot) && this.firsts.at(slot.position) === 0;
    }

    private depend(this: mut<Ledger>, root: uint32, cell: RegionId): void {
        const next = this.present.count();
        const known = this.pairs.insert(root, cell.position, next);
        if (known === null) {
            this.present.append(0);
            this.nexts.append(0);
            this.outlive(root, cell, next);
        }
        const pair = known ?? next;
        if (this.present.at(pair) !== 0) {
            return;
        }
        this.present.replace(pair, 1);
        this.nexts.replace(pair, 0);
        const last = this.lasts.at(root);
        if (last === 0) {
            this.firsts.replace(root, pair + 1);
        } else {
            this.nexts.replace(last - 1, pair + 1);
        }
        this.lasts.replace(root, pair + 1);
    }

    // The cell can still hold its loan when the scope of the root has ended.
    private outlive(this: mut<Ledger>, root: uint32, cell: RegionId, pair: uint32): void {
        const slot: Slot = this.body.rows.slots.at(new Id<Slot>(root));
        if (relays(slot)) {
            return;
        }
        const scope = slot.scope;
        const first = this.scopes.end(scope);
        const later = this.scopes.end(this.body.rows.slots.at(this.rootOf(cell)).scope);
        if (first === null || (later !== null && later.position <= first.position)) {
            return;
        }
        this.outerFirst.extend(scope.position + 1);
        this.outerLast.extend(scope.position + 1);
        this.outerNext.extend(pair + 1);
        const last = this.outerLast.at(scope.position);
        if (last === 0) {
            this.outerFirst.replace(scope.position, pair + 1);
        } else {
            this.outerNext.replace(last - 1, pair + 1);
        }
        this.outerLast.replace(scope.position, pair + 1);
    }

    over(cell: RegionId): boolean {
        const slot = this.body.rows.slots.at(new Id<Slot>(this.storage.regions.at(cell).root));
        const end = this.scopes.end(slot.scope);
        return end !== null && end.position < this.now;
    }

    // Follows the steps of a place. A loan leads to everything that it can refer to.
    reach(this: mut<Ledger>, held: Lending, id: PlaceId): Reach | null {
        const place: Place = this.body.rows.places.at(id);
        const root = place.root;
        if (!is<Id<Slot>>(root)) {
            return null;
        }
        const slot: Slot = this.body.rows.slots.at(root);
        const start = this.storage.slot(root);
        let reach = new Reach(start, slot.type, slot.content);
        for (let position: uint32 = 0; position < place.steps.count; position += 1) {
            const step: Step = this.body.rows.steps.at(this.body.rows.pool.at(place.steps, position));
            if (is<TargetStep>(step)) {
                this.follow(held, reach, step.type);
            } else {
                this.descend(reach, step);
            }
        }
        return move(reach);
    }

    // What the slot is, or what the loan in it refers to.
    behind(this: mut<Ledger>, held: Lending, id: SlotId): Reach {
        const slot: Slot = this.body.rows.slots.at(id);
        const start = this.storage.slot(id);
        let reach = new Reach(start, slot.type, slot.content);
        if (!slot.content.owned()) {
            this.follow(held, reach, slot.type);
        }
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
            if (this.storage.stays(rowAt(reach.ends, position).region)) {
                return true;
            }
        }
        return false;
    }

    private descend(this: mut<Ledger>, reach: mut<Reach>, step: Step): void {
        let content = ownedPassing;
        if (is<ArmStep>(step)) {
            this.keep(reach, step.type);
        }
        if (is<FieldStep>(step)) {
            content = this.evidence.field(reach.type, step.position).content;
        }
        const direct = reach.direct();
        // An index in a part that this body has made does not count from the start of the source.
        const shifted = is<ElementStep>(step) && !reach.unchanged && this.evidence.partial(reach.type);
        // An arm is the same region as its union.
        const arm = is<ArmStep>(step) ? step.type : null;
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const end = rowAt(reach.ends, position);
            const whole = !direct && this.storage.closed(end.region);
            if (whole && (!content.owned() || arm !== null)) {
                continue;
            }
            const region = whole
                ? this.storage.inner(end.region, stepType(step))
                : this.below(end.region, reach.type, step, content.owned(), shifted);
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
            if (known === null || meet(this.evidence, known, view)) {
                appendRow(ends, end);
            }
        }
        const all = rowCount(ends) === rowCount(reach.ends);
        reach.ends = move(ends);
        if (all) {
            return;
        }
        // What is left has nothing to do with the changes of a place that was taken out.
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const end = rowAt(reach.ends, position);
            const next = new Reached(
                end.region,
                new Way(end.way.through, noMembers<Region>(), end.way.view, end.way.extent, end.way.readBacking),
            );
            exchangeRow(reach.ends, position, next);
        }
    }

    // `owner` is the type that has the step.
    private below(
        this: mut<Ledger>,
        region: RegionId,
        owner: TypeId,
        step: Step,
        owned: boolean,
        shifted: boolean,
    ): RegionId {
        if (is<FieldStep>(step)) {
            return this.storage.part(region, owner, step, owned);
        }
        if (is<SharedStep>(step)) {
            return this.storage.shared(region, step);
        }
        if (is<ElementStep>(step)) {
            const index = step.index;
            const known = !shifted && is<Id<Constant>>(index) ? this.evidence.index(index) : null;
            return this.storage.element(region, owner, known, step.type);
        }
        // The key of an entry is apart from its value, but not from the key of another one.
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
    private cross(
        this: mut<Ledger>,
        held: Lending,
        reach: mut<Reach>,
        place: Reached,
        cell: RegionId,
        ends: mut<List<Reached>>,
    ): void {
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
            if (given !== null && !entry.region.same(given)) {
                reach.unchanged = false;
            }
            const places = landings(this.storage, this.supports, held, entry, type);
            for (let at: uint32 = 0; at < rowCount(places); at += 1) {
                const row: Reached = rowAt(places, at);
                const separate = independent(entry);
                const relay = separate && !isLoop(this.body.rows.slots.at(this.rootOf(cell)));
                const all = this.supports.cells.union(relay ? place.way.through : used, row.way.through);
                const needed = this.supports.cells.union(separate ? place.way.needs : needs, row.way.needs);
                const extent = row.way.extent ?? (separate ? row.region : null);
                addEnd(ends, new Reached(row.region, new Way(all, needed, row.way.view, extent, row.way.readBacking)));
            }
        }
    }

    // The cells of the loans that the release of a value uses. A function or an interface value knows it only by itself.
    cleaned(this: mut<Ledger>, held: Lending, region: RegionId, type: TypeId): IdList<Region> {
        let result = new IdList<Region>();
        for (let position: uint32 = 0; position < this.evidence.loanCount(type); position += 1) {
            const loan = this.evidence.loan(type, position);
            if (!loan.cleanup && !loan.access.owned()) {
                continue;
            }
            const cells = positionCells(this.storage, region, type, position);
            for (let next: uint32 = 0; next < cells.count(); next += 1) {
                const support = this.supportOf(held, cells.at(next));
                if (loan.cleanup || this.supports.cleans(support)) {
                    result.append(cells.at(next));
                }
            }
        }
        return move(result);
    }

    list(this: mut<Ledger>, cell: RegionId): void {
        while (this.listed.count() <= cell.position) {
            this.listed.append(0);
        }
        if (this.listed.at(cell.position) !== 0) {
            return;
        }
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
            if (support !== null && this.supports.at(support).broken()) {
                found = true;
            }
        }
        while (this.struck.count() > kept) {
            this.struck.pop();
        }
        return found;
    }
}
