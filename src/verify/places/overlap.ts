import { Id } from "../../base/identity/id.js";
import { zeros, Uint32Vector } from "../../base/identity/uint32-vector.js";
import { IdList } from "../../base/identity/list.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { type OperationInputs, partSlots, resultOf } from "../../core/bodies/inputs.js";
import { wholeSlot } from "../../core/bodies/fillers.js";
import { Call } from "../../core/operations/call.js";
import { FieldStep, PayloadStep, type Place, type Step } from "../../core/storage/place.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { inputOf } from "../effects/course.js";
import type { Ledger } from "./access.js";
import { type Lending, noSupport, type SupportId } from "../state/supports.js";
import { ArrayBuild, ClosureBuild, InterfaceBuild, Widen } from "../../core/operations/build.js";
import type { Operation, OperationId, OperationRow } from "../../core/operations/operation.js";
import { type Parts, Unpack } from "../../core/operations/parts.js";
import { Split } from "../../core/operations/split.js";
import { Borrow, Copy, Move, Write } from "../../core/operations/transfer.js";
import type { InstanceKey } from "../../core/storage/key.js";
import { CaptureSlot, InputSlot, isLoop, Slot, type SlotId } from "../../core/storage/slot.js";
import type { RegionId, Regions } from "../../flow/regions.js";
import { Error, is, move, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Course } from "../effects/course.js";
import type { Entry, Reached, Touch, Way } from "../state/entries.js";
import { afterOperation, beforeOperation, completedRoute, enteringBody, failedEnd, type Points, replacing, shortening } from "../state/recording.js";
import type { Storage } from "../state/storage.js";
import type { Supports } from "../state/supports.js";
import { compareAccess, compareParent, compareRetained, compareTransfer, type Request, type RequestId } from "./demands.js";
import { separate } from "./splits.js";
import type { Records } from "./records.js";

// The movable value may contain grants into other storage. A reference
// behind a provided loan belongs to that loan's backing, not to the holder.
export function internal(storage: Storage, target: RegionId, backing: RegionId): boolean {
    if (storage.behind(target) || storage.behind(backing)) return false;
    return storage.regions.at(target).root === storage.regions.at(backing).root;
}

// The holder, its parent grants and the backing have different invalidators.
// A pin protects the identity of the path without reading its contents.
export function cuts(ledger: Ledger, cell: RegionId, entry: Entry, region: RegionId, touch: Touch): boolean {
    const regions: borrow<Regions> = ledger.storage.regions;
    const supports: borrow<Supports> = ledger.supports;
    if (entry.status.cut !== null) return false;
    if (entry.access.pins) {
        if (!touch.changes || !touch.whole) return false;
        if (regions.reaches(entry.region, region)) return true;
    } else {
        if (touch.shallow) return entry.access.changes && regions.reaches(region, entry.region);
        if (!touch.changes && !entry.access.changes) return false;
        if (regions.overlaps(entry.region, region)) return true;
        if (!touch.whole) return false;
    }
    const through = entry.way.through;
    for (let position: uint32 = 0; position < supports.cells.count(through); position += 1) {
        const parent = supports.cells.at(through, position);
        // Transferring the whole carrier keeps a sibling parent with its
        // child. Conflicting grants to external storage still reach handoff.
        if (!entry.access.pins && regions.within(cell, region) && regions.within(parent, region)) continue;
        if (regions.overlaps(parent, region)) return true;
    }
    return false;
}

// Whether the loan in the cell came from the source of a loop that the current operation does not allow, or the source from it.
export function follows(ledger: mut<Ledger>, held: Lending, cell: RegionId, support: SupportId): boolean {
    for (let position: uint32 = 0; position < ledger.unlocked.count(); position += 1) {
        const cells = ledger.storage.ofSlot(ledger.unlocked.at(position));
        if (cells.count() !== 1) continue;
        const source = ledger.supports.needs(held.get(cells.at(0)) ?? noSupport());
        const needs = ledger.supports.needs(support);
        if (ledger.supports.cells.contains(source, cell) || ledger.supports.cells.contains(needs, cells.at(0))) return true;
    }
    return false;
}

// A read can pass through a failed loop source without depending on its continuing authority.
export function viaFailedLoop(ledger: mut<Ledger>, entry: Entry): boolean {
    for (let i: uint32 = 0; i < ledger.unlocked.count(); i += 1) {
        const slot = ledger.unlocked.at(i);
        ledger.work += 1;
        if (!isLoop(ledger.body.rows.slots.at(slot))) continue;
        const cells = ledger.storage.ofSlot(slot);
        if (cells.count() === 1 && ledger.supports.cells.contains(entry.way.through, cells.at(0))) return true;
    }
    return false;
}

export function dependents(ledger: mut<Ledger>, id: SupportId, parent: RegionId): IdList<Entry> {
    let result = new IdList<Entry>();
    for (let i: uint32 = 0; i < ledger.supports.entryCount(id); i += 1) {
        const entry = ledger.supports.entryAt(id, i);
        ledger.work += 1;
        if (entry.status.cut !== null || !ledger.supports.cells.contains(entry.way.needs, parent)) continue;
        result.append(ledger.supports.entryId(id, i));
    }
    return move(result);
}

// The parent cell may itself have moved. Follow the actual path of the
// operand and compare only grants with the backing that was reached.
function parentOf(ledger: Ledger, path: Way, root: uint32): RegionId | null {
    const cells = path.through;
    for (let i: uint32 = 0; i < ledger.supports.cells.count(cells); i += 1) {
        const cell = ledger.supports.cells.at(cells, i);
        if (ledger.rootOf(cell).position === root) return cell;
    }
    return null;
}

function matched(ledger: mut<Ledger>, request: RequestId, a: SupportId, b: SupportId, region: RegionId): boolean {
    let seen = false;
    for (let i: uint32 = 0; i < ledger.supports.entryCount(a); i += 1) {
        const first = ledger.supports.entryAt(a, i);
        if (!ledger.storage.regions.overlaps(first.region, region)) continue;
        for (let j: uint32 = 0; j < ledger.supports.entryCount(b); j += 1) {
            const second = ledger.supports.entryAt(b, j);
            ledger.work += 1;
            if (!ledger.storage.regions.overlaps(second.region, region)) continue;
            seen = true;
            const left = basis(ledger.body.rows, ledger.storage.regions, first);
            const right = basis(ledger.body.rows, ledger.storage.regions, second);
            if (ledger.comparisons.paired(request, left, right)) return true;
        }
    }
    // A parent need not have the same backing, e.g. a write to the
    // holder itself. That access cannot be excluded by a backing pair.
    return !seen;
}

export function joint(ledger: mut<Ledger>, held: Lending, at: Reached, cell: RegionId, entry: Entry): boolean {
    if (separate(ledger, held, at, entry.region)) return false;
    const by = ledger.begun ?? ledger.operation().position;
    const slot = ledger.rootOf(cell);
    const temporary = ledger.suppliers.fillers.loan(slot);
    const root = temporary === null ? slot : ledger.body.rows.places.at(temporary.place).root;
    if (!is<Id<Slot>>(root)) return true;
    const other = root.position;
    const source = ledger.comparisons.source(by, other);
    if (source === null) return true;
    const first = parentOf(ledger, at.way, source);
    const second = temporary === null ? cell : parentOf(ledger, entry.way, other);
    if (first === null || second === null) return true;
    const point = ledger.point;
    if (point === null) throw new Error("Missing reborrow point");
    const request = ledger.comparisons.request(point, source, other, compareParent);
    const a = ledger.supportOf(held, first);
    const b = ledger.supportOf(held, second);
    return matched(ledger, request, a, b, at.region);
}

// Each initial input has its own origin. A new grant uses the operation
// which first created it, even after its slot has been copied or moved.
export function basis(rows: BodyRows, regions: Regions, entry: Entry): uint32 {
    const grant = entry.status.grant;
    return grant === null ? regions.at(entry.region).root : rows.slots.count() + grant.position;
}

// A selected incoming slot, or a grant fixed by this transfer.
class Source implements ImplicitlyCopyable {
    readonly slot: uint32;
    readonly fixed: uint32 | null;

    constructor(slot: uint32, fixed: uint32 | null) {
        this.slot = slot;
        this.fixed = fixed;
    }
}

function parts(rows: BodyRows, form: Parts, slot: uint32): Source {
    const results = partSlots(rows, form);
    for (let i: uint32 = 0; i < results.count(); i += 1) {
        if (results.at(i).position !== slot) continue;
        const from = is<Split>(form) ? form.source : is<Unpack>(form) ? form.value : form.value;
        return new Source(from.position, null);
    }
    return new Source(slot, null);
}

function incoming(rows: BodyRows, by: OperationId, op: Operation, slot: uint32): Source {
    const same = new Source(slot, null);
    const fresh = new Source(slot, rows.slots.count() + by.position);
    if (is<Write>(op)) {
        const place = rows.places.at(op.place);
        const root = place.root;
        if (!is<Id<Slot>>(root) || root.position !== slot) return same;
        const value = op.value;
        return is<Id<Slot>>(value) ? new Source(value.position, null) : fresh;
    }
    if (is<Parts>(op)) return parts(rows, op, slot);
    const result = resultOf(op);
    if (result === null || result.position !== slot) return same;
    if (is<Copy | Move>(op)) {
        const root = rows.places.at(is<Copy>(op) ? op.place : op.place).root;
        return is<Id<Slot>>(root) ? new Source(root.position, null) : fresh;
    }
    if (is<InterfaceBuild>(op)) return new Source(op.value.position, null);
    if (is<Widen>(op)) {
        const value = op.value;
        return is<Id<Slot>>(value) ? new Source(value.position, null) : fresh;
    }
    return fresh;
}

function definition(points: Points, edge: uint32): OperationId | null {
    const from = points.from(edge);
    const destination = points.phase(points.to(edge));
    const phase = points.phase(from);
    if (phase === replacing || phase === shortening) {
        if (destination !== afterOperation && destination !== failedEnd) return null;
    } else if (destination !== afterOperation || phase !== beforeOperation || points.route(edge) !== completedRoute) return null;
    return new Id<OperationRow>(points.site(from));
}

// Index the straight intervals of the reached graph, not the order of
// operation allocation. An interval has one predecessor at each step.
// A gap in point numbers is always a boundary, even on a straight path.
class Transfers {
    private readonly starts: Uint32Vector;
    private readonly definitions: List<Uint32Vector>;

    constructor(rows: BodyRows, points: Points) {
        let starts = zeros(points.count());
        let definitions = createList<Uint32Vector>();
        for (let i: uint32 = 0; i < rows.slots.count(); i += 1) appendRow(definitions, new Uint32Vector(0xffff_ffff));
        for (let i: uint32 = 0; i < points.count(); i += 1) {
            starts.replace(i, i);
            if (i === 0 || points.incoming(i) !== 1) continue;
            const edge = points.predecessor(i, 0);
            const from = points.from(edge);
            if (from !== i - 1 || points.frame(i) !== points.frame(from) || points.mate(edge) !== null) continue;
            if (points.phase(from) === enteringBody || points.route(edge) !== completedRoute) continue;
            const start = starts.at(from);
            starts.replace(i, start);
            const by = definition(points, edge);
            if (by === null) continue;
            const op = rows.operations.at(by).operation;
            if (is<Parts>(op)) {
                const slots = partSlots(rows, op);
                for (let j: uint32 = 0; j < slots.count(); j += 1) editRow(definitions, slots.at(j).position).append(i);
            } else if (is<Write>(op)) {
                const root = rows.places.at(op.place).root;
                if (is<Id<Slot>>(root)) editRow(definitions, root.position).append(i);
            } else {
                const slot = resultOf(op);
                if (slot !== null) editRow(definitions, slot.position).append(i);
            }
        }
        this.starts = move(starts);
        this.definitions = move(definitions);
    }

    private last(slot: uint32, point: uint32): uint32 {
        const list: borrow<Uint32Vector> = rowAt(this.definitions, slot);
        if (list.count() === 0 || list.at(0) > point) return 0;
        return list.at(list.last(point));
    }

    private prior(point: uint32, left: uint32, right: uint32): uint32 {
        const first = this.starts.at(point);
        if (first === point) return point;
        const a = this.last(left, point);
        const b = left === right ? a : this.last(right, point);
        const latest = a > b ? a : b;
        return latest > first ? latest : first;
    }

    private before(records: mut<Records>, id: RequestId, edge: uint32, left: uint32, right: uint32): void {
        const request = records.comparisons.at(id.position);
        if (records.points.to(edge) !== request.point) throw new Error("Mismatched comparison predecessor");
        const from = this.prior(records.points.from(edge), left, right);
        // A split cannot inherit an intact return, even if both inputs
        // later trace to the same call in a loop.
        const split = left !== right && (request.kind.same(compareTransfer) || request.kind.same(compareRetained));
        const premise = records.comparisons.ask(from, left, right, split ? compareParent : request.kind);
        records.comparisons.require(id, edge, premise);
    }

    // One actual pair of operands. If a side is new, the other side alone
    // is required before the operation. Never combine two solved may sets.
    private transfer(records: mut<Records>, id: RequestId, edge: uint32, left: Source, right: Source): void {
        if (left.fixed === null && right.fixed === null) {
            this.before(records, id, edge, left.slot, right.slot);
            return;
        }
        if (left.fixed !== null && right.fixed !== null) {
            records.comparisons.seed(id, edge);
            records.comparisons.offer(id, left.fixed, right.fixed);
            return;
        }
        const slot = left.fixed === null ? left.slot : right.slot;
        const from = this.prior(records.points.from(edge), slot, slot);
        const kind = records.comparisons.at(id.position).kind;
        const source = kind.same(compareTransfer) || kind.same(compareRetained) ? compareParent : kind;
        const premise = records.comparisons.ask(from, slot, slot, source);
        records.comparisons.rename(id, edge, premise, left.fixed, right.fixed);
    }

    // A field installation preserves other positions. A transfer of a carrier
    // can therefore compare the new field to a previous field on the same edge.
    private install(records: mut<Records>, id: RequestId, edge: uint32, op: Write, by: OperationId): void {
        const rows: borrow<BodyRows> = records.body.rows;
        const request = records.comparisons.at(id.position);
        const left = incoming(rows, by, op, request.left);
        const right = incoming(rows, by, op, request.right);
        const place = rows.places.at(op.place);
        const root = place.root;
        const partial = place.steps.count !== 0 && is<Id<Slot>>(root);
        // Writing through a loan can change its referent without installing
        // any grant. A copied scalar then supplies no part of the carrier.
        if (partial && (request.kind.same(compareTransfer) || request.kind.same(compareRetained))) {
            const value = op.value;
            const slot = is<Id<Slot>>(value) ? rows.slots.at(value) : null;
            if (slot === null || (slot.content.owned() && records.evidence.loanCount(slot.type) === 0)) {
                this.before(records, id, edge, request.left, request.right);
                return;
            }
        }
        this.transfer(records, id, edge, left, right);
        if (!partial || !is<Id<Slot>>(root)) return;
        const original = new Source(root.position, null);
        if (request.left === root.position) this.transfer(records, id, edge, original, right);
        if (request.right === root.position) this.transfer(records, id, edge, left, original);
        if (request.left === root.position && request.right === root.position) this.transfer(records, id, edge, original, original);
    }

    // Each constituent of a construction comes from this particular input
    // list. A closure takes all its captures together, in written order.
    private build(records: mut<Records>, inputs: OperationInputs, id: RequestId, edge: uint32, by: OperationId): void {
        const request = records.comparisons.at(id.position);
        const op = records.body.rows.operations.at(by).operation;
        const result = resultOf(op);
        if (result === null) throw new Error("Construction without a result");
        const run = inputs.of(by);
        if (run.count() === 0) {
            const left = incoming(records.body.rows, by, op, request.left);
            const right = incoming(records.body.rows, by, op, request.right);
            this.transfer(records, id, edge, left, right);
            return;
        }
        const first = request.left === result.position;
        const second = request.right === result.position;
        const width: uint32 = first ? run.count() : 1;
        const height: uint32 = second ? run.count() : 1;
        for (let i: uint32 = 0; i < width; i += 1) {
            const left = first ? run.at(i).slot.position : request.left;
            for (let j: uint32 = 0; j < height; j += 1) {
                const right = second ? run.at(j).slot.position : request.right;
                this.before(records, id, edge, left, right);
            }
        }
    }

    predecessor(records: mut<Records>, inputs: OperationInputs, id: RequestId, edge: uint32): void {
        const request = records.comparisons.at(id.position);
        if (records.points.phase(records.points.from(edge)) === enteringBody) {
            // An intact input or capture was checked by its supplier. Mixed
            // pairs from partial writes and splits ask for compareParent.
            if ((request.kind.same(compareTransfer) || request.kind.same(compareRetained)) && request.left === request.right) {
                const role = records.body.rows.slots.at(new Id<Slot>(request.left)).role;
                if (is<InputSlot | CaptureSlot>(role)) {
                    records.comparisons.exclude(id, edge, request.left);
                    return;
                }
            }
            records.comparisons.seed(id, edge);
            records.comparisons.offer(id, request.left, request.right);
            return;
        }
        const by = definition(records.points, edge);
        if (by === null) {
            this.before(records, id, edge, request.left, request.right);
            return;
        }
        const op = records.body.rows.operations.at(by).operation;
        // Both positions arise on this one execution. Its checked return
        // proves compatibility before the signature merges their origins.
        // A single supply of one position has no mixed pair from a later
        // write. A comparison across positions needs the checked return.
        const retained = request.kind.same(compareRetained);
        if (is<Call>(op) && (retained || (request.kind.same(compareTransfer) && is<Id<InstanceKey>>(op.target)))) {
            const result = op.result;
            if (result !== null && request.left === result.position && request.right === result.position) {
                records.comparisons.exclude(id, edge, by.position);
                return;
            }
        }
        // A carrier borrowed for a call offers its fields. Compare the two
        // carried positions in the source, not two copies of the outer grant.
        if (is<Borrow>(op) && (retained || request.kind.same(compareTransfer))) {
            const root = records.body.rows.places.at(op.place).root;
            if (is<Id<Slot>>(root)) {
                const left = request.left === op.result.position ? root.position : request.left;
                const right = request.right === op.result.position ? root.position : request.right;
                this.before(records, id, edge, left, right);
                return;
            }
        }
        if (is<Write>(op)) this.install(records, id, edge, op, by);
        else if (is<ArrayBuild | ClosureBuild>(op)) this.build(records, inputs, id, edge, by);
        else {
            const left = incoming(records.body.rows, by, op, request.left);
            const right = incoming(records.body.rows, by, op, request.right);
            this.transfer(records, id, edge, left, right);
        }
    }
}

// An operand may be reserved at several matched entries of the same
// finalizer. Number its points once, separately from the end of the call.
class Reservations {
    private first: Uint32Vector;
    private next: Uint32Vector;

    constructor(rows: BodyRows, points: Points) {
        this.first = zeros(rows.operations.count());
        this.next = zeros(points.count());
        for (let i: uint32 = 0; i < points.count(); i += 1) {
            if (points.phase(i) !== beforeOperation || points.incoming(i) === 0) continue;
            const by = points.site(i);
            this.next.replace(i, this.first.at(by));
            this.first.replace(by, i + 1);
        }
    }

    private require(records: mut<Records>, by: uint32, left: uint32, right: uint32): void {
        let at = this.first.at(by);
        while (at !== 0) {
            records.comparisons.ask(at - 1, left, right, compareParent);
            records.comparisons.ask(at - 1, right, left, compareParent);
            at = this.next.at(at - 1);
        }
    }

    project(course: Course, records: mut<Records>, request: Request): void {
        if (!request.kind.same(compareAccess)) return;
        const left = new Id<Slot>(request.left);
        const right = new Id<Slot>(request.right);
        const a = course.fillers.loan(left);
        const b = course.fillers.loan(right);
        if (a === null || b === null) return;
        const first = records.scopes.filler(left);
        const second = records.scopes.filler(right);
        if (first === null || second === null) throw new Error("Missing reborrow operation");
        const x = records.body.rows.places.at(a.place).root;
        const y = records.body.rows.places.at(b.place).root;
        if (!is<Id<Slot>>(x) || !is<Id<Slot>>(y) || x.same(y)) return;
        records.comparisons.reserve(first.position, second.position, x.position, y.position);
        this.require(records, first.position, x.position, y.position);
        this.require(records, second.position, x.position, y.position);
        records.comparisons.ask(request.point, x.position, y.position, compareParent);
        records.comparisons.ask(request.point, y.position, x.position, compareParent);
    }
}

// Registration grows the same queue backwards to a fixed point. Only then
// is the forward solution started, once for this body.
export function solveComparisons(course: Course, records: mut<Records>): void {
    const count = records.comparisons.count();
    if (count === 0) return;
    const transfers = new Transfers(records.body.rows, records.points);
    const reservations = new Reservations(records.body.rows, records.points);
    for (let i: uint32 = 0; i < count; i += 1) {
        const request = records.comparisons.at(i);
        reservations.project(course, records, request);
    }
    for (let i: uint32 = 0; i < records.comparisons.count(); i += 1) {
        const point = records.comparisons.pointAt(i);
        for (let j: uint32 = 0; j < records.points.incoming(point); j += 1) {
            const edge = records.points.predecessor(point, j);
            transfers.predecessor(records, course.inputs, new Id<Request>(i), edge);
        }
    }
    if (!records.comparisons.solve()) throw new Error("No grounded comparison answer");
}

// A copy of a shared handle changes the storage of the handle. Its
// payload is still the original payload. Only follow unique definitions.
function copiedHandle(ledger: mut<Ledger>, held: Lending, slot: SlotId): RegionId | null {
    let at = slot;
    for (let i: uint32 = 0; i < ledger.body.rows.slots.count(); i += 1) {
        ledger.work += 1;
        const op = ledger.suppliers.fillers.only(at);
        if (is<Write>(op)) {
            const input = op.value;
            if (!is<Id<Slot>>(input)) return null;
            at = input;
            continue;
        }
        if (!is<Copy | Move>(op)) {
            if (!ledger.suppliers.fillers.original(at)) return null;
            const original = ledger.behind(held, at);
            return rowCount(original.ends) === 1 ? rowAt(original.ends, 0).region : null;
        }
        const place = is<Copy>(op) ? op.place : op.place;
        const from = wholeSlot(ledger.body.rows, place);
        if (from !== null) {
            at = from;
            continue;
        }
        const root = ledger.body.rows.places.at(place).root;
        if (!is<Id<Slot>>(root) || !ledger.suppliers.fillers.original(root)) return null;
        const source = ledger.reach(held, place);
        if (source === null || rowCount(source.ends) !== 1) return null;
        return rowAt(source.ends, 0).region;
    }
    return null;
}

export function lockIdentity(ledger: mut<Ledger>, held: Lending, entry: Entry): RegionId {
    const grant = entry.status.grant;
    if (grant === null) return entry.region;
    const op = ledger.body.rows.operations.at(grant).operation;
    if (!is<Call>(op) || op.inputs.count === 0) return entry.region;
    const receiver = inputOf(ledger.body, op, 0);
    if (!is<Id<Slot>>(receiver)) return entry.region;
    const loan = ledger.suppliers.fillers.loan(receiver);
    if (loan === null) return entry.region;
    const place: Place = ledger.body.rows.places.at(loan.place);
    const root = place.root;
    if (!is<Id<Slot>>(root) || place.steps.count === 0) return entry.region;
    const first: Step = ledger.body.rows.steps.at(ledger.body.rows.pool.at(place.steps, 0));
    if (!is<PayloadStep>(first)) return entry.region;
    const source = copiedHandle(ledger, held, root);
    if (source === null || !ledger.storage.exact(source)) return entry.region;
    let region = ledger.storage.payload(source, first.type);
    for (let i: uint32 = 1; i < place.steps.count; i += 1) {
        const step: Step = ledger.body.rows.steps.at(ledger.body.rows.pool.at(place.steps, i));
        if (!is<FieldStep>(step)) return entry.region;
        region = ledger.storage.field(region, step.position, step.type, true);
    }
    return ledger.storage.exact(region) ? region : entry.region;
}
