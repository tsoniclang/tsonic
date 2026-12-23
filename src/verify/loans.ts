import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { noMembers, type SetId } from "../base/id-sets.js";
import type { Body } from "../core/body.js";
import { ordinaryForm } from "../core/function.js";
import { ClosureBuild } from "../core/build.js";
import { type BuiltInTarget, Call, elementUse } from "../core/call.js";
import { Arithmetic, Bound, Compare, Convert, Find, Not, Test, Unary } from "../core/compute.js";
import { Protect, Start, Yield } from "../core/control.js";
import type { Edge } from "../core/edge.js";
import { Inputs, resultOf } from "../core/inputs.js";
import { rootScope, type ScopeId, type ScopeMark } from "../core/marks.js";
import type { OperationId, OperationRow } from "../core/operation.js";
import type { Operand, Place, PlaceId } from "../core/place.js";
import { isResult, Slot, type SlotId } from "../core/slot.js";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "../core/transfer.js";
import { issueLOAN02, issueLOCK02, issueORIGIN02, issueSUSPEND03 } from "../diagnostics/codes.js";
import type { DiagnosticCode } from "../diagnostics/detail.js";
import { chargeFlow } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Merge } from "../flow/paths.js";
import type { Region } from "../flow/regions.js";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import { Ledger, type Lending, type Reach } from "./access.js";
import { Blame, declared, filledAt, spanOf } from "./blame.js";
import type { TypeId } from "../types/type-rows.js";
import { type Course, inputOf } from "./course.js";
import { Access, by, Entry, Reached } from "./entries.js";
import type { Evidence } from "./evidence.js";
import type { Fallible } from "./fallible.js";
import type { Handover } from "./handover.js";
import { Misuse } from "./journal.js";
import { Installation, Origins, settled } from "./origins.js";
import { Quiet } from "./quiet.js";
import type { Recording } from "./recording.js";
import { suspends } from "./outcome.js";
import { enclosed, passed, persist, started } from "./retention.js";
import { type Suppliers, wholeSlot } from "./suppliers.js";
import type { Rule } from "./rule.js";
import { Arms } from "./arms.js";
import { givenBy, returnOf, Returns } from "./returns.js";
import type { Scopes } from "./scopes.js";
import type { Subject } from "./subjects.js";
import { join, pooled, promised } from "./supply.js";
import { noSupport, type Support, type SupportId } from "./supports.js";
import { loansIn } from "./uses.js";
import type { Departing } from "./waiting.js";

// Whether the release of a slot can use a loan. Only a function or an interface value itself knows what it owns.
function cleans(slot: Slot, evidence: Evidence): boolean {
    if (!slot.content.owned()) return false;
    for (let position: uint32 = 0; position < evidence.loanCount(slot.type); position += 1) {
        const loan = evidence.loan(slot.type, position);
        if (loan.cleanup || loan.access.owned()) return true;
    }
    return false;
}

// Those of the slots whose release can use a loan.
function cleaning(body: Body, evidence: Evidence, slots: IdList<Subject>): IdList<Slot> {
    let result = new IdList<Slot>();
    for (let position: uint32 = 0; position < slots.count(); position += 1) {
        const slot = new Id<Slot>(slots.at(position).position);
        if (cleans(body.rows.slots.at(slot), evidence)) result.append(slot);
    }
    return move(result);
}

function guards(body: Body): boolean {
    for (let row: uint32 = 0; row < body.rows.operations.count(); row += 1) {
        if (is<Protect>(body.rows.operations.at(new Id<OperationRow>(row)).operation)) return true;
    }
    return false;
}

// What each loan depends on, and whether it can still be used.
export class Loans implements Rule<Region, Support>, Merge<Region, Support> {
    private readonly body: borrow<Body, course>;
    private readonly evidence: borrow<Evidence, course>;
    private readonly scopes: borrow<Scopes, scopes>;
    private readonly fallible: borrow<Fallible, fallible>;
    // The result of the body outlives what the caller has lent.
    private readonly lasting: boolean;
    private ledger: origins<Ledger, course | scopes | suppliers>;
    blame: Blame;
    private origins: Origins;
    private handover: mut<Handover, handover>;
    private inputs: Inputs;
    // The loans of the value that the current operation creates or stores: one for each loan position.
    private moved: List<SupportId>;
    // Where the current operation stores it. Empty if the result is a slot.
    private targets: List<Reach>;
    private refused: boolean;
    // The slots of each scope whose release uses loans, in the order of release.
    private hooks: List<IdList<Slot>>;
    private hooked: boolean;
    // Something can happen between a return and the end of the body. Then the return that waits is known.
    private readonly guarded: boolean;
    private arms: Arms;
    private readonly quiet: Quiet;
    private waiting: Returns;

    constructor(course: Course, scopes: Scopes, handover: mut<Handover>, fallible: Fallible, suppliers: Suppliers) {
        const body: borrow<Body> = course.body;
        const evidence: borrow<Evidence> = course.evidence;
        this.fallible = fallible;
        this.lasting = !evidence.form().same(ordinaryForm);
        this.body = body;
        this.evidence = evidence;
        this.scopes = scopes;
        this.ledger = new Ledger(body, evidence, scopes, suppliers);
        this.blame = new Blame();
        this.origins = new Origins();
        this.handover = handover;
        this.inputs = new Inputs();
        this.moved = createList<SupportId>();
        this.targets = createList<Reach>();
        this.refused = false;
        this.hooks = createList<IdList<Slot>>();
        this.hooked = false;
        this.guarded = guards(body);
        this.waiting = new Returns(body);
        this.arms = new Arms(body);
        for (let position: uint32 = 0; position < body.rows.scopes.count(); position += 1) {
            const found = cleaning(body, evidence, scopes.all(new Id<ScopeMark>(position)));
            if (found.count() !== 0) this.hooked = true;
            appendRow(this.hooks, move(found));
        }
        const asked = this.guarded || this.hooked;
        this.quiet = new Quiet(body, evidence, fallible, asked);
    }

    private charge(this: mut<Loans>, operation: OperationId, reports: mut<Reports>): boolean {
        const work = this.ledger.work;
        this.ledger.work = 0;
        return work === 0 || reports.spend(work) || reports.admitWork(chargeFlow, work, spanOf(this.ledger, operation));
    }

    private useAll(this: mut<Loans>, held: mut<Lending>, cells: IdList<Region>, operation: OperationId): void {
        if (!this.blame.useAll(this.ledger, held, cells, operation)) this.refused = true;
    }

    skips(operation: OperationId): boolean { return this.quiet.at(operation); }

    take(this: mut<Loans>, held: mut<Lending>, operation: OperationId, reports: mut<Reports>): boolean {
        const row = this.body.rows.operations.at(operation).operation;
        this.ledger.begin(operation);
        this.inputs.read(this.body.rows, row);
        while (rowCount(this.moved) !== 0) popRow(this.moved);
        while (rowCount(this.targets) !== 0) popRow(this.targets);
        this.refused = false;
        if (is<Unpin>(row)) this.blame.unpin(this.ledger, held, row.pin, operation);
        else this.useInputs(held, operation);
        if (is<Copy>(row)) this.read(held, row.place, false, operation);
        else if (is<Test>(row)) {
            this.arms.tested(row.result, operation);
            this.test(held, row.place, operation);
        }
        else if (is<Compare>(row)) this.pair(held, row.left, row.right, operation);
        else if (is<Arithmetic>(row)) this.pair(held, row.left, row.right, operation);
        else if (is<Bound>(row)) this.pair(held, row.index, row.length, operation);
        else if (is<Find>(row)) this.pair(held, row.map, row.key, operation);
        else if (is<Unary>(row)) this.operand(held, row.operand, operation);
        else if (is<Not>(row)) this.operand(held, row.operand, operation);
        else if (is<Convert>(row)) this.operand(held, row.operand, operation);
        else if (is<Move>(row)) this.read(held, row.place, true, operation);
        else if (is<Borrow>(row)) this.lend(held, row, operation);
        else if (is<Pin>(row)) this.pin(held, row);
        else if (is<Write>(row)) this.write(held, row, operation);
        else if (is<Call>(row)) this.call(held, row, operation);
        else if (is<Yield>(row)) this.hand(held, row, operation);
        else if (is<Start>(row)) started(this.handover, this.ledger, operation);
        else {
            if (is<ClosureBuild>(row)) {
                this.handover.captured(this.ledger, held, row);
                enclosed(this.handover, this.ledger, held, row, operation);
            }
            pooled(this.ledger, held, this.inputs, row, this.moved);
        }
        this.drain(held);
        if (suspends(row)) {
            this.ledger.suspend(held);
            this.certain(issueSUSPEND03, operation);
        }
        return this.charge(operation, reports);
    }

    // The value of a sequence outlives what the body has.
    private hand(this: mut<Loans>, held: Lending, row: Yield, operation: OperationId): void {
        const value = row.value;
        if (!is<Id<Slot>>(value) || this.refused) return;
        const cells = this.ledger.storage.ofSlot(value);
        this.collect(held, cells);
        if (!persist(this.handover, this.ledger, this.moved, value, operation)) this.refused = true;
    }

    private useInputs(this: mut<Loans>, held: mut<Lending>, operation: OperationId): void {
        for (let position: uint32 = 0; position < this.inputs.count(); position += 1) {
            const input = this.inputs.at(position);
            if (!input.taken || this.ledger.storage.bare(input.slot)) continue;
            const cells = this.ledger.storage.ofSlot(input.slot);
            this.useAll(held, cells, operation);
        }
    }

    private call(this: mut<Loans>, held: mut<Lending>, row: Call, operation: OperationId): void {
        this.handover.called(this.ledger, held, row);
        passed(this.handover, this.ledger, held, row);
        promised(this.ledger, held, row, this.moved);
        const use = elementUse(row.target);
        if (use !== null) this.elements(held, row, use, operation);
    }

    // The operation puts something into a list, takes something out of it or releases something in it.
    private elements(this: mut<Loans>, held: mut<Lending>, row: Call, target: BuiltInTarget, operation: OperationId): void {
        const list = inputOf(this.body, row, 0);
        const type = this.evidence.element(target.type);
        if (!is<Id<Slot>>(list) || type === null) throw new Error("Expected the loan of a list");
        const reach = this.ledger.elements(held, list, type);
        const use = target.operation.effect.elements;
        if (use.releases) this.discard(held, reach, operation);
        if (use.takes) this.gather(held, reach);
        if (!use.adds) return;
        const value = inputOf(this.body, row, row.inputs.count - 1);
        if (is<Id<Slot>>(value)) {
            const source = this.ledger.behind(held, value);
            this.gather(held, source);
            if (this.refused) return;
            if (!reach.persists) this.admit(reach, value, operation);
            else if (!persist(this.handover, this.ledger, this.moved, value, operation)) this.refused = true;
        }
        appendRow(this.targets, move(reach));
    }

    // The loans of the values there.
    private gather(this: mut<Loans>, held: Lending, reach: Reach): void {
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const region = rowAt(reach.ends, position).region;
            const cells = this.ledger.storage.all(region, reach.type, reach.content.owned());
            this.collect(held, cells);
        }
    }

    // The loans of the slots that the operation takes over are somewhere else now.
    private drain(this: mut<Loans>, held: mut<Lending>): void {
        for (let position: uint32 = 0; position < this.inputs.count(); position += 1) {
            const input = this.inputs.at(position);
            if (!input.taken || this.ledger.storage.bare(input.slot)) continue;
            const cells = this.ledger.storage.ofSlot(input.slot);
            this.clear(held, cells);
        }
    }

    private clear(this: mut<Loans>, held: mut<Lending>, cells: IdList<Region>): void {
        for (let position: uint32 = 0; position < cells.count(); position += 1) {
            this.ledger.store(held, cells.at(position), noSupport());
        }
    }

    // Goes to a place, which uses the loans on the way.
    private go(this: mut<Loans>, held: mut<Lending>, place: PlaceId, operation: OperationId): Reach | null {
        const reach = this.ledger.reach(held, place);
        if (reach === null) return null;
        let used = new IdList<Region>();
        for (let position: uint32 = 0; position < rowCount(reach.crossed); position += 1) {
            const region = rowAt(reach.crossed, position).region;
            used.append(this.ledger.storage.cell(region));
        }
        this.useAll(held, used, operation);
        return move(reach);
    }

    // The value in the place is read or lent as a whole, so all its loans are used.
    private examine(this: mut<Loans>, held: mut<Lending>, reach: Reach, operation: OperationId): void {
        if (this.refused) return;
        let found = new IdList<Region>();
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const region = rowAt(reach.ends, position).region;
            loansIn(this.ledger, held, region, found);
        }
        this.useAll(held, found, operation);
    }

    private strike(this: mut<Loans>, held: mut<Lending>, reach: Reach, changes: boolean, operation: OperationId): void {
        if (this.refused) return;
        for (let position: uint32 = 0; position < rowCount(reach.crossed); position += 1) {
            this.ledger.strike(held, rowAt(reach.crossed, position), changes, false);
        }
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            this.ledger.strike(held, rowAt(reach.ends, position), changes, true);
        }
        this.certain(issueLOAN02, operation);
    }

    // The release of a guard and the next round of a loop are certain, so the operation itself is wrong.
    private certain(this: mut<Loans>, code: DiagnosticCode, operation: OperationId): void {
        const site = spanOf(this.ledger, operation);
        for (let position: uint32 = 0; position < this.ledger.unlocked.count(); position += 1) {
            this.blame.add(new Misuse(code, site, declared(this.ledger, this.ledger.unlocked.at(position), site)));
        }
    }

    // The whole of a slot without loans to which no loan refers.
    private idle(place: PlaceId): boolean {
        const slot = wholeSlot(this.body, place);
        return slot !== null && this.ledger.idle(slot);
    }

    // An operand is read through its loan. Two objects are compared like this.
    private pair(this: mut<Loans>, held: mut<Lending>, left: Operand, right: Operand, operation: OperationId): void {
        this.operand(held, left, operation);
        this.operand(held, right, operation);
    }

    private operand(this: mut<Loans>, held: mut<Lending>, value: Operand, operation: OperationId): void {
        if (is<Id<Place>>(value) && !this.refused) this.test(held, value, operation);
    }

    // A test takes no loan over. It is a read of the value for everything else.
    private test(this: mut<Loans>, held: mut<Lending>, place: PlaceId, operation: OperationId): void {
        if (this.idle(place)) return;
        const reach = this.go(held, place, operation);
        if (reach === null) return;
        this.examine(held, reach, operation);
        this.strike(held, reach, false, operation);
    }

    private read(this: mut<Loans>, held: mut<Lending>, place: PlaceId, moving: boolean, operation: OperationId): void {
        if (this.idle(place)) return;
        const reach = this.go(held, place, operation);
        if (reach === null) return;
        this.examine(held, reach, operation);
        this.strike(held, reach, moving, operation);
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const region = rowAt(reach.ends, position).region;
            const cells = this.ledger.storage.all(region, reach.type, reach.content.owned());
            this.collect(held, cells);
            if (moving) this.clear(held, cells);
        }
    }

    private collect(this: mut<Loans>, held: Lending, cells: IdList<Region>): void {
        for (let position: uint32 = 0; position < cells.count(); position += 1) {
            const support = this.ledger.supportOf(held, cells.at(position));
            join(this.ledger, this.moved, position, support);
        }
    }

    private lend(this: mut<Loans>, held: mut<Lending>, row: Borrow, operation: OperationId): void {
        const changes = row.access.mutable();
        let reach = this.go(held, row.place, operation);
        if (reach === null) return;
        this.examine(held, reach, operation);
        this.strike(held, reach, changes, operation);
        // Lowering gives a loan for change no other view than the stored type.
        const narrowed = !row.view.same(reach.type);
        if (narrowed) this.ledger.keep(reach, row.view);
        let support = noSupport();
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const end = rowAt(reach.ends, position);
            const view: TypeId | null = narrowed ? row.view : end.way.view;
            const access = new Access(changes, false, false);
            support = this.ledger.supports.withEntry(support, new Entry(end.region, access, end.way.seen(view)));
        }
        join(this.ledger, this.moved, 0, support);
    }

    // Uses no loan on the way. The operation that comes for the place does it.
    private pin(this: mut<Loans>, held: Lending, row: Pin): void {
        const reach = this.ledger.reach(held, row.place);
        if (reach === null) return;
        let support = noSupport();
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const end = rowAt(reach.ends, position);
            support = this.ledger.supports.withEntry(support, new Entry(end.region, new Access(false, true, false), end.way.seen(null)));
        }
        join(this.ledger, this.moved, 0, support);
    }

    private write(this: mut<Loans>, held: mut<Lending>, row: Write, operation: OperationId): void {
        if (this.idle(row.place)) return;
        const value = row.value;
        if (is<Id<Slot>>(value)) {
            const cells = this.ledger.storage.ofSlot(value);
            this.collect(held, cells);
        }
        const reach = this.go(held, row.place, operation);
        if (reach === null) return;
        this.discard(held, reach, operation);
        this.strike(held, reach, true, operation);
        if (is<Id<Slot>>(value) && !this.refused) {
            if (!reach.persists && !(this.lasting && this.stored(row.place))) this.admit(reach, value, operation);
            else if (!persist(this.handover, this.ledger, this.moved, value, operation)) this.refused = true;
        }
        if (reach.content.owned() && !this.refused) this.handover.wrote(this.ledger, reach, operation);
        if (!reach.content.owned() && !this.stored(row.place)) this.fresh(held, reach);
        appendRow(this.targets, move(reach));
    }

    private stored(place: PlaceId): boolean {
        const root = this.body.rows.places.at(place).root;
        return is<Id<Slot>>(root) && isResult(this.body.rows.slots.at(root));
    }

    // A write into a filled loan goes through the loan, so this one installs the first loan.
    private fresh(this: mut<Loans>, held: Lending, reach: Reach): void {
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const cell = this.ledger.storage.cell(rowAt(reach.ends, position).region);
            const support = this.ledger.supportOf(held, cell);
            if (this.ledger.supports.entryCount(support) !== 0) throw new Error("A loan is installed twice");
        }
    }

    // The old value ends. Its hook can use its loans.
    private discard(this: mut<Loans>, held: mut<Lending>, reach: Reach, operation: OperationId): void {
        if (!reach.content.owned()) return;
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const region = rowAt(reach.ends, position).region;
            const cells = this.ledger.cleaned(held, region, reach.type);
            this.useAll(held, cells, operation);
        }
    }

    // Checks what the new value depends on.
    private admit(this: mut<Loans>, reach: Reach, value: SlotId, operation: OperationId): void {
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const end = rowAt(reach.ends, position);
            const root = this.ledger.rootOf(end.region);
            const returned = reach.direct() && isResult(this.body.rows.slots.at(root));
            if (returned) this.origins.prepare(this.ledger, root);
            const cells = this.ledger.storage.all(end.region, reach.type, reach.content.owned());
            for (let next: uint32 = 0; next < rowCount(this.moved); next += 1) {
                const call = new Installation(rowAt(this.moved, next), returned, reach.direct());
                const entry = this.origins.refused(this.ledger, call, end, cells.at(next));
                if (entry === null) continue;
                const site = filledAt(this.ledger, value, spanOf(this.ledger, operation));
                const related = declared(this.ledger, this.ledger.rootOf(entry.region), site);
                this.blame.add(new Misuse(issueORIGIN02, site, related));
                this.refused = true;
                return;
            }
        }
    }

    give(this: mut<Loans>, held: mut<Lending>, operation: OperationId, reports: mut<Reports>): boolean {
        if (this.refused) return true;
        const result = resultOf(this.body.rows.operations.at(operation).operation);
        if (rowCount(this.targets) !== 0) {
            const reach = popRow(this.targets);
            const row = this.body.rows.operations.at(operation).operation;
            const value = is<Write>(row) ? row.value : null;
            if (is<Id<Slot>>(value)) this.choice(reach, value);
            this.install(held, reach);
            const guard = is<Write>(row) ? wholeSlot(this.body, row.place) : null;
            if (guard !== null) this.lock(held, guard);
        }
        else if (result !== null && !this.ledger.storage.bare(result)) {
            const region = this.ledger.storage.slot(result);
            const cells = this.ledger.storage.ofSlot(result);
            this.put(held, cells, new Reached(region, by(noMembers<Region>())), true);
            this.lock(held, result);
        }
        return this.charge(operation, reports);
    }

    // A thread that takes a lock twice waits for itself. The guard of `using` is the one that has a name.
    private lock(this: mut<Loans>, held: Lending, slot: SlotId): void {
        if (this.body.rows.slots.at(slot).name === null) return;
        const other = this.ledger.locked(held, slot);
        if (other === null) return;
        const site = declared(this.ledger, slot, this.evidence.routine());
        this.blame.add(new Misuse(issueLOCK02, site, declared(this.ledger, other, site)));
    }

    // The arms of a choice store different loans in one temporary.
    private choice(this: mut<Loans>, reach: Reach, value: SlotId): void {
        const by = this.scopes.filler(value);
        if (by === null || !reach.direct() || rowCount(reach.ends) !== 1) return;
        const region = rowAt(reach.ends, 0).region;
        if (this.body.rows.slots.at(this.ledger.rootOf(region)).name !== null) return;
        const cells = this.ledger.storage.all(region, reach.type, reach.content.owned());
        const sources = this.ledger.storage.ofSlot(value);
        for (let position: uint32 = 0; position < rowCount(this.moved); position += 1) {
            this.ledger.made(cells.at(position), rowAt(this.moved, position), sources.at(position), by);
        }
    }

    private install(this: mut<Loans>, held: mut<Lending>, reach: Reach): void {
        const only = rowCount(reach.ends) === 1;
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const end = rowAt(reach.ends, position);
            const cells = this.ledger.storage.all(end.region, reach.type, reach.content.owned());
            const exact = only && this.ledger.storage.exact(end.region);
            this.put(held, cells, end, exact);
        }
    }

    // Several positions can have the same cell. They follow each other.
    private put(this: mut<Loans>, held: mut<Lending>, cells: IdList<Region>, at: Reached, exact: boolean): void {
        for (let position: uint32 = 0; position < cells.count(); position += 1) {
            const cell = cells.at(position);
            const known = position < rowCount(this.moved) ? rowAt(this.moved, position) : noSupport();
            const support = settled(this.ledger, known, at);
            const again = position !== 0 && cells.at(position - 1).same(cell);
            if (exact && !again) {
                this.ledger.store(held, cell, support);
                continue;
            }
            const before = this.ledger.supportOf(held, cell);
            const both = this.ledger.supports.union(before, support);
            this.ledger.store(held, cell, both);
        }
    }

    // The slots end one after the other. The hook of an owner is the last use of its loans.
    leave(this: mut<Loans>, held: Lending, scope: ScopeId, edge: Edge, reports: mut<Reports>): boolean {
        // The caller owns this one.
        const result = givenBy(this.body, edge);
        if (this.guarded && result !== null && scope.same(rootScope())) {
            this.blame.waited(this.ledger, held, result, edge.operation);
        }
        if (!this.hooked) return true;
        this.blame.endings.leave(scope, edge);
        const count = rowAt(this.hooks, scope.position).count();
        this.ledger.work += count;
        for (let position: uint32 = 0; position < count; position += 1) {
            const slot = rowAt(this.hooks, scope.position).at(position);
            if (result !== null && slot.same(result)) continue;
            this.blame.endings.until(this.scopes.rank(slot));
            const region = this.ledger.storage.slot(slot);
            const cells = this.ledger.cleaned(held, region, this.body.rows.slots.at(slot).type);
            this.blame.release(this.ledger, held, slot, cells, edge);
        }
        this.blame.endings.done();
        return this.charge(edge.operation, reports);
    }

    spills(scope: ScopeId | null, operation: OperationId): boolean { return this.fallible.at(scope, operation); }

    record(this: mut<Loans>, recording: Recording): void {
        this.blame.recording = recording;
        this.handover.active = recording.findings;
    }

    arrive(this: mut<Loans>, held: mut<Lending>, protect: OperationId, waiting: Departing, reports: mut<Reports>): boolean {
        const edge = waiting.edge;
        const slot = waiting.slot;
        if (edge !== null && slot !== null && !waiting.failing) this.waiting.wait(slot, edge.operation);
        return true;
    }

    resume(this: mut<Loans>, held: mut<Lending>, protect: OperationId, waiting: Departing, reports: mut<Reports>): boolean {
        return true;
    }

    // The result was needed up to this point.
    abandon(this: mut<Loans>, held: mut<Lending>, scope: ScopeId, edge: Edge, slot: SlotId, reports: mut<Reports>): boolean {
        const returned = this.waiting.of(slot);
        if (returned === null || this.scopes.builds) return true;
        this.blame.waited(this.ledger, held, slot, returned);
        const cells = this.ledger.storage.ofSlot(slot);
        this.clear(held, cells);
        return this.charge(edge.operation, reports);
    }

    // The result of a return can come from a local loan. The end of its scope does not break it, because the result can depend
    // only on what the caller has lent.
    private outliving(this: mut<Loans>, operation: OperationId): SetId<Region> {
        let kept = noMembers<Region>();
        const exit = returnOf(this.body, operation);
        const result: SlotId | null = exit === null ? null : exit.value;
        if (result === null) return kept;
        const cells = this.ledger.storage.ofSlot(result);
        for (let position: uint32 = 0; position < cells.count(); position += 1) {
            kept = this.ledger.supports.cells.add(kept, cells.at(position));
        }
        return kept;
    }

    end(key: Id<Region>): OperationId | null {
        return this.scopes.end(this.body.rows.slots.at(this.ledger.rootOf(key)).scope);
    }

    // What is still lent from the scope is broken.
    quit(this: mut<Loans>, held: mut<Lending>, scope: ScopeId, operation: OperationId, reports: mut<Reports>): boolean {
        this.ledger.begin(operation);
        const kept = this.outliving(operation);
        this.ledger.part(held, scope, kept);
        return this.charge(operation, reports);
    }

    forget(this: mut<Loans>, held: mut<Lending>, scope: ScopeId, operation: OperationId, reports: mut<Reports>): boolean {
        this.ledger.begin(operation);
        const count = this.scopes.all(scope).count();
        for (let position: uint32 = 0; position < count; position += 1) {
            const slot = this.scopes.all(scope).at(position).position;
            this.ledger.work += 1;
            for (let cell = this.ledger.storage.first(slot); cell !== null; cell = this.ledger.storage.after(cell)) {
                held.set(cell, null);
                this.ledger.work += 1;
            }
        }
        return this.charge(operation, reports) && this.quit(held, scope, operation, reports);
    }

    enter(this: mut<Loans>, held: mut<Lending>, choice: OperationId, taken: boolean): void {
        const slot = this.arms.without(this.body, this.ledger.evidence, choice, taken);
        if (slot === null) return;
        const cells = this.ledger.storage.ofSlot(slot);
        this.ledger.work += cells.count();
        this.clear(held, cells);
    }

    mark(): uint32 { return this.blame.journal.count(); }
    rewind(this: mut<Loans>, mark: uint32): void { this.blame.rewind(mark); }

    merge(this: mut<Loans>, key: Id<Region>, left: SupportId | null, right: SupportId | null): SupportId | null {
        return this.ledger.joined(key, left, right);
    }
}
