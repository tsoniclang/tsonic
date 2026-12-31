import { strike, start as startLoan, suspend, witness } from "../places/conflicts.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import type { Body } from "../../core/bodies/body.js";
import { wholeSlot } from "../../core/bodies/fillers.js";
import { ordinaryForm } from "../../core/bodies/function.js";
import { ArrayBuild, ClosureBuild, InterfaceBuild, Widen } from "../../core/operations/build.js";
import { Call, type ElementAccess, elementUse } from "../../core/operations/call.js";
import { MachineTarget, ReplaceValue } from "../../core/operations/machine.js";
import { Arithmetic, Bound, Compare, Convert, Not, OpenCompute, Test, Unary } from "../../core/operations/compute.js";
import { Background, Start, Yield } from "../../core/operations/control.js";
import type { Edge } from "../../core/bodies/edge.js";
import { type OperationInputs, resultOf } from "../../core/bodies/inputs.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Parts } from "../../core/operations/parts.js";
import type { Operand, Place, PlaceId, Taken } from "../../core/storage/place.js";
import { isResult, Slot, type SlotId } from "../../core/storage/slot.js";
import { Split } from "../../core/operations/split.js";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "../../core/operations/transfer.js";
import { suspends } from "../../core/bodies/walk.js";
import { issueLOAN02, issueORIGIN02, issueSUSPEND03 } from "../../diagnostics/codes.js";
import { chargeFlow } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Merge } from "../../flow/paths.js";
import type { Region, RegionId } from "../../flow/regions.js";
import { type borrow, Error, is, move, type mut, type origins, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import { Ledger } from "../places/access.js";
import { Arena } from "../../base/identity/arena.js";
import type { FieldCut } from "../../core/bodies/verified.js";
import { separateFields } from "../places/holders.js";
import { Blame, declared, filledAt, spanOf } from "../obligations/blame.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { type Course, inputOf } from "../effects/course.js";
import { Access, Entry, granted, type Reach, Touch } from "../state/entries.js";
import type { Evidence } from "../state/evidence.js";
import type { Fallible } from "../obligations/fallible.js";
import type { Handover } from "../releases/handover.js";
import { Misuse } from "../places/journal.js";
import { chosen, fill, fresh, install, reborrow } from "../obligations/installing.js";
import { admissionFits, admissionIndependent, admissionInternal, Installation, Origins } from "../places/origins.js";
import { divide, shares } from "../obligations/parts.js";
import { hold } from "../places/pins.js";
import { halves } from "../places/splits.js";
import { Quiet } from "../obligations/quiet.js";
import type { Recording } from "../state/recording.js";
import { enclosed, passed, persist, started, stored } from "../releases/retention.js";
import type { Suppliers } from "../effects/suppliers.js";
import type { Rule } from "../effects/rule.js";
import { without } from "../state/arms.js";
import type { Scopes } from "../state/scopes.js";
import type { Records } from "../places/records.js";
import { callLoans, collect, join, pooled } from "../places/supply.js";
import { type Lending, noSupport, type Support, type SupportId } from "../state/supports.js";
import { UseEvidence } from "../places/chains.js";
import { endUses, loansIn, observe } from "../places/uses.js";
import type { Departing } from "../effects/waiting.js";
import { Closing, ScopeExit } from "../obligations/closing.js";
import { handoff, launched, packed, returning, selfLoan } from "./handoffs.js";
import { Cells, loanCells } from "../state/inside.js";

// What each loan depends on, and whether it can still be used.
export class Loans implements Rule<Region, Support>, Merge<Region, Support> {
    private readonly body: borrow<Body, course>;
    private readonly scopes: borrow<Scopes, records>;
    private readonly fallible: borrow<Fallible, fallible>;
    private readonly lasting: boolean;
    private ledger: origins<Ledger, course | records | suppliers>;
    blame: Blame;
    private origins: Origins;
    private handover: mut<Handover, handover>;
    private readonly inputs: borrow<OperationInputs, course>;
    private moved: List<SupportId>;
    private cells: IdList<Region>;
    private targets: List<Reach>;
    private given: List<SupportId>;
    private refused: boolean;
    private closing: origins<Closing, course | records>;
    private readonly quiet: Quiet;

    constructor(course: Course, records: Records, handover: mut<Handover>, fallible: Fallible, suppliers: Suppliers) {
        const body: borrow<Body> = course.body;
        const evidence: borrow<Evidence> = course.evidence;
        this.fallible = fallible;
        this.lasting = !evidence.form().same(ordinaryForm);
        this.body = body;
        const scopes: borrow<Scopes> = records.scopes;
        this.scopes = scopes;
        this.ledger = new Ledger(course, records, suppliers);
        this.blame = new Blame();
        this.origins = new Origins();
        this.handover = handover;
        this.inputs = course.inputs;
        this.moved = createList<SupportId>();
        this.cells = new IdList<Region>();
        this.targets = createList<Reach>();
        this.given = createList<SupportId>();
        this.refused = false;
        const closing = new Closing(course, scopes);
        const asked = closing.asked() || records.hasEndWait();
        this.closing = move(closing);
        this.quiet = new Quiet(course, fallible, asked);
    }

    private charge(this: mut<Loans>, operation: OperationId, reports: mut<Reports>): boolean {
        const work = this.ledger.spent();
        return work === 0 || reports.spend(work) || reports.admitWork(chargeFlow, work, spanOf(this.ledger, operation));
    }

    skips(operation: OperationId): boolean {
        return this.quiet.at(operation) && !this.ledger.records.mayWait(operation);
    }

    take(this: mut<Loans>, held: mut<Lending>, operation: OperationId, reports: mut<Reports>): boolean {
        const row = this.body.rows.operations.at(operation).operation;
        this.ledger.begin(operation);
        witness(this.ledger, held, this.handover.crossings);
        while (rowCount(this.moved) !== 0) {
            popRow(this.moved);
        }
        while (rowCount(this.targets) !== 0) {
            popRow(this.targets);
        }
        while (rowCount(this.given) !== 0) {
            popRow(this.given);
        }
        this.refused = false;
        observe(this.ledger, held, operation, false);
        if (is<Unpin>(row)) {
            this.blame.unpin(this.ledger, held, row.pin, operation);
        } else {
            this.useInputs(held, operation);
        }
        if (is<Copy>(row)) {
            this.read(held, row.place, row.result, operation);
        } else if (is<Test>(row)) {
            this.test(held, row.place, operation);
        } else if (is<Compare>(row)) {
            this.pair(held, row.left, row.right, operation);
        } else if (is<Arithmetic>(row)) {
            this.pair(held, row.left, row.right, operation);
        } else if (is<OpenCompute>(row)) {
            const right = row.right;
            if (right === null) {
                this.operand(held, row.left, operation);
            } else {
                this.pair(held, row.left, right, operation);
            }
        } else if (is<Bound>(row)) {
            this.pair(held, row.index, row.length, operation);
        } else if (is<Unary>(row)) {
            this.operand(held, row.operand, operation);
        } else if (is<Not>(row)) {
            this.operand(held, row.operand, operation);
        } else if (is<Convert>(row)) {
            this.operand(held, row.operand, operation);
        } else if (is<Move>(row)) {
            this.read(held, row.place, null, operation);
        } else if (is<Borrow>(row)) {
            this.lend(held, row, operation);
        } else if (is<Pin>(row)) {
            this.pin(held, row, operation);
        } else if (is<Write>(row)) {
            this.write(held, row, operation);
        } else if (is<Call>(row)) {
            this.call(held, row, operation);
        } else if (is<Yield>(row)) {
            this.hand(held, row.value, operation);
        } else if (is<Background>(row)) {
            this.hand(held, row.value, operation);
        } else if (is<Start>(row)) {
            started(this.handover, this.ledger, operation);
        } else if (is<Split>(row)) {
            this.operand(held, row.at, operation);
            const cells = this.ledger.storage.ofSlot(row.source);
            collect(this.ledger, held, cells, this.moved);
        } else if (is<Parts>(row)) {
            shares(this.ledger, held, row, this.moved);
        } else {
            if (is<ClosureBuild>(row)) {
                this.handover.captured(this.ledger, held, row);
                enclosed(this.handover, this.ledger, held, row, operation);
            }
            pooled(this.ledger, held, this.inputs.of(operation), row, this.moved);
        }
        this.drain(held, operation);
        if (suspends(row) || this.ledger.records.waitRank(this.ledger.point, null) !== null) {
            suspend(this.ledger, held, this.handover.crossings, null);
            this.blame.certain(this.ledger, issueSUSPEND03, operation);
        }
        return this.charge(operation, reports);
    }

    // An item or a background task can outlive the caller.
    private hand(this: mut<Loans>, held: Lending, value: Taken, operation: OperationId): void {
        if (!is<Id<Slot>>(value) || this.refused) {
            return;
        }
        const cells = this.ledger.storage.ofSlot(value);
        collect(this.ledger, held, cells, this.moved);
        if (!persist(this.handover, this.ledger, this.moved, value, operation)) {
            this.refused = true;
        }
    }
    private useInputs(this: mut<Loans>, held: mut<Lending>, operation: OperationId): void {
        const op = this.body.rows.operations.at(operation).operation;
        const transfers = is<Call | Background | Yield | ClosureBuild | ArrayBuild | InterfaceBuild | Widen>(op);
        const result = this.blame.recording.findings ? returning(this.ledger, held, operation) : null;
        if (result !== null) {
            this.blame.add(result);
            this.refused = true;
        }
        // Only a refused input drops out. Independent inputs still begin in source order.
        let active = createList<boolean>();
        for (let position: uint32 = 0; position < this.inputs.of(operation).count(); position += 1) {
            const input = this.inputs.of(operation).at(position);
            if ((!input.taken && !is<Call>(op)) || this.ledger.storage.bare(input.slot)) {
                appendRow(active, false);
                continue;
            }
            const check = input.taken && transfers && this.blame.recording.findings;
            const refusal = check ? handoff(this.ledger, held, input.slot, operation) : null;
            if (refusal !== null) {
                this.blame.add(refusal);
            }
            const cells = this.ledger.storage.ofSlot(input.slot);
            const usable = this.blame.useAll(this.ledger, held, cells, operation) && refusal === null;
            appendRow(active, usable);
            if (!usable) {
                this.refused = true;
            }
        }
        for (let position: uint32 = 0; position < rowCount(active); position += 1) {
            if (rowAt(active, position)) {
                this.start(held, position, operation, active);
            }
        }
    }

    private start(
        this: mut<Loans>,
        held: mut<Lending>,
        first: uint32,
        operation: OperationId,
        active: mut<List<boolean>>,
    ): void {
        const slot = this.inputs.of(operation).at(first).slot;
        if (!this.ledger.waits(slot)) {
            return;
        }
        const by = this.scopes.filler(slot);
        if (by === null) {
            return;
        }
        startLoan(this.ledger, held, slot, by);
        this.blame.certain(this.ledger, issueLOAN02, by);
        for (let position: uint32 = 0; position < rowCount(active); position += 1) {
            if (position === first || !rowAt(active, position)) {
                continue;
            }
            const cells = this.ledger.storage.ofSlot(this.inputs.of(operation).at(position).slot);
            let usable = this.blame.useAll(this.ledger, held, cells, operation);
            for (let next: uint32 = 0; usable && next < cells.count(); next += 1) {
                usable = this.blame.clash(this.ledger, held, cells.at(next), by, operation);
            }
            if (!usable) {
                this.refused = true;
                exchangeRow(active, position, false);
            }
        }
    }

    private call(this: mut<Loans>, held: mut<Lending>, row: Call, operation: OperationId): void {
        this.handover.called(this.ledger, held, row);
        passed(this.handover, this.ledger, held, row);
        callLoans(this.ledger, held, row, this.moved);
        const use = elementUse(row.target);
        if (use !== null) {
            this.elements(held, row, use, operation);
        } else if (is<MachineTarget>(row.target) && is<ReplaceValue>(row.target.operation)) {
            this.replace(held, row, operation);
        }
    }

    // Both inputs and both outputs share the origin positions of T.
    // Gather the inputs before publishing either output.
    private replace(this: mut<Loans>, held: mut<Lending>, row: Call, operation: OperationId): void {
        const loan = inputOf(this.body, row, 0);
        if (!is<Id<Slot>>(loan)) {
            throw new Error("Expected the loan of a place");
        }
        const reach = this.ledger.behind(held, loan);
        this.gather(held, reach);
        const value = inputOf(this.body, row, 1);
        if (is<Id<Slot>>(value)) {
            const cells = this.ledger.storage.ofSlot(value);
            collect(this.ledger, held, cells, this.moved);
            if (!this.refused) {
                this.admit(reach, value, operation);
            }
            if (this.ledger.lasting(reach)) {
                this.keep(value, operation);
            }
        }
        this.giveResult();
        appendRow(this.targets, move(reach));
    }

    private giveResult(this: mut<Loans>): void {
        for (let position: uint32 = 0; position < rowCount(this.moved); position += 1) {
            appendRow(this.given, rowAt(this.moved, position));
        }
    }

    private elements(
        this: mut<Loans>,
        held: mut<Lending>,
        row: Call,
        target: ElementAccess,
        operation: OperationId,
    ): void {
        const list = inputOf(this.body, row, 0);
        const type = this.ledger.evidence.inside(target.type);
        if (!is<Id<Slot>>(list) || type === null) {
            throw new Error("Expected the loan of a list");
        }
        const reach = this.ledger.elements(held, list, type);
        const use = target.use;
        if (use.releases) {
            this.discard(held, reach, operation);
        }
        // Releasing elements does not change the origins of the receiver.
        if (use.takes || use.mixes) {
            this.gather(held, reach);
        }
        if (!use.adds && !use.mixes) {
            return;
        }
        if (use.takes) {
            this.giveResult();
            while (rowCount(this.moved) !== 0) {
                popRow(this.moved);
            }
        }
        // Transfer and both forms of append have the source range at input two.
        const value = inputOf(this.body, row, target.spreads ? 2 : row.inputs.count - 1);
        if (use.adds && is<Id<Slot>>(value)) {
            const source = target.spreads ? this.ledger.elements(held, value, type) : this.ledger.behind(held, value);
            this.gather(held, source);
            if (this.refused) {
                return;
            }
            this.admit(reach, value, operation);
            if (this.ledger.lasting(reach)) {
                this.keep(value, operation);
            }
        }
        appendRow(this.targets, move(reach));
    }

    // The value goes to a place that can be there after every loan.
    private keep(this: mut<Loans>, value: SlotId, operation: OperationId): void {
        if (!this.refused && !persist(this.handover, this.ledger, this.moved, value, operation)) {
            this.refused = true;
        }
    }

    private gather(this: mut<Loans>, held: Lending, reach: Reach): void {
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            this.gatherAt(held, rowAt(reach.ends, position).region, reach);
        }
    }

    private gatherAt(this: mut<Loans>, held: Lending, region: RegionId, reach: Reach): Cells {
        const cells = new Cells(this.ledger.storage, region, reach.type, reach.content.owned());
        for (let position: uint32 = 0; position < cells.positions; position += 1) {
            for (let next: uint32 = 0; next < cells.count(position); next += 1) {
                const support = this.ledger.supportOf(held, cells.at(position, next));
                join(this.ledger, this.moved, position, support);
            }
        }
        return move(cells);
    }

    // The loans of the slots that the operation takes over are somewhere else now.
    private drain(this: mut<Loans>, held: mut<Lending>, operation: OperationId): void {
        const inputCount = this.inputs.of(operation).count();
        for (let position: uint32 = 0; position < inputCount; position += 1) {
            const input = this.inputs.of(operation).at(position);
            if (!input.taken || this.ledger.storage.bare(input.slot)) {
                continue;
            }
            const cells = this.ledger.storage.ofSlot(input.slot);
            this.ledger.clear(held, cells);
        }
    }

    // Goes to a place, which uses the loans on the way.
    private go(this: mut<Loans>, held: mut<Lending>, place: PlaceId, operation: OperationId): Reach | null {
        const reach = this.ledger.reach(held, place);
        if (reach === null) {
            return null;
        }
        this.cells.clear();
        for (let position: uint32 = 0; position < rowCount(reach.crossed); position += 1) {
            loanCells(this.ledger.storage, rowAt(reach.crossed, position).region, this.cells);
        }
        if (!this.blame.useAll(this.ledger, held, this.cells, operation)) {
            this.refused = true;
        }
        return move(reach);
    }

    // The value in the place is read or lent as a whole, so all its loans are used.
    private examine(this: mut<Loans>, held: mut<Lending>, reach: Reach, operation: OperationId): void {
        if (this.refused) {
            return;
        }
        this.cells.clear();
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const region = rowAt(reach.ends, position).region;
            loansIn(this.ledger, held, region, this.cells);
        }
        if (!this.blame.useAll(this.ledger, held, this.cells, operation)) {
            this.refused = true;
        }
    }

    private strike(this: mut<Loans>, held: mut<Lending>, reach: Reach, changes: boolean, operation: OperationId): void {
        if (this.refused) {
            return;
        }
        for (let position: uint32 = 0; position < rowCount(reach.crossed); position += 1) {
            strike(this.ledger, held, rowAt(reach.crossed, position), new Touch(changes, false, false));
        }
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            strike(this.ledger, held, rowAt(reach.ends, position), new Touch(changes, true, false));
        }
        this.blame.certain(this.ledger, issueLOAN02, operation);
    }

    // The whole of a slot without loans to which no loan refers.
    private idle(place: PlaceId): boolean {
        const slot = wholeSlot(this.body.rows, place);
        return slot !== null && this.ledger.idle(slot);
    }

    // An operand is read through its loan. Two objects are compared like this.
    private pair(this: mut<Loans>, held: mut<Lending>, left: Operand, right: Operand, operation: OperationId): void {
        this.operand(held, left, operation);
        this.operand(held, right, operation);
    }

    private operand(this: mut<Loans>, held: mut<Lending>, value: Operand, operation: OperationId): void {
        if (is<Id<Place>>(value) && !this.refused) {
            this.test(held, value, operation);
        }
    }

    // A test takes no loan over. It is a read of the value for everything else.
    private test(this: mut<Loans>, held: mut<Lending>, place: PlaceId, operation: OperationId): void {
        if (this.idle(place)) {
            return;
        }
        const reach = this.go(held, place, operation);
        if (reach === null) {
            return;
        }
        this.examine(held, reach, operation);
        this.strike(held, reach, false, operation);
    }

    // `copied` is the slot of the copy, and null if the place is emptied.
    private read(
        this: mut<Loans>,
        held: mut<Lending>,
        place: PlaceId,
        copied: SlotId | null,
        operation: OperationId,
    ): void {
        if (this.idle(place)) {
            return;
        }
        const reach = this.go(held, place, operation);
        if (reach === null) {
            return;
        }
        const moving = copied === null;
        this.examine(held, reach, operation);
        this.strike(held, reach, moving, operation);
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const cells = this.gatherAt(held, rowAt(reach.ends, position).region, reach);
            if (!moving || cells.loose) {
                continue;
            }
            for (let next: uint32 = 0; next < cells.positions; next += 1) {
                this.ledger.store(held, cells.at(next, 0), noSupport());
            }
        }
    }

    private lend(this: mut<Loans>, held: mut<Lending>, row: Borrow, operation: OperationId): void {
        const changes = row.access.mutable();
        let reach = this.go(held, row.place, operation);
        if (reach === null) {
            return;
        }
        this.examine(held, reach, operation);
        // A loan that waits is only a read here.
        const begins = changes && !this.ledger.waits(row.result);
        this.strike(held, reach, begins, operation);
        // Lowering gives a loan for change no other view than the stored type.
        const narrowed = !row.view.same(reach.type);
        if (narrowed) {
            this.ledger.keep(reach, row.view);
        }
        reborrow(this.ledger, held, row, operation);
        let support = noSupport();
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const end = rowAt(reach.ends, position);
            const view: TypeId | null = narrowed ? row.view : end.way.view;
            const access = new Access(changes && !end.way.readBacking, false, false);
            support = this.ledger.supports.withEntry(
                support,
                new Entry(end.region, access, end.way.seen(view), granted(operation)),
            );
        }
        join(this.ledger, this.moved, 0, support);
    }

    private pin(this: mut<Loans>, held: mut<Lending>, row: Pin, operation: OperationId): void {
        const reach = this.go(held, row.place, operation);
        if (reach === null || this.refused) {
            return;
        }
        const support = hold(this.ledger, held, reach);
        this.blame.certain(this.ledger, issueLOAN02, operation);
        join(this.ledger, this.moved, 0, support);
    }

    private write(this: mut<Loans>, held: mut<Lending>, row: Write, operation: OperationId): void {
        if (this.idle(row.place)) {
            return;
        }
        const value = row.value;
        if (is<Id<Slot>>(value)) {
            const cells = this.ledger.storage.ofSlot(value);
            collect(this.ledger, held, cells, this.moved);
        }
        const reach = this.go(held, row.place, operation);
        if (reach === null) {
            return;
        }
        const root = this.body.rows.places.at(row.place).root;
        const result = is<Id<Slot>>(root) && isResult(this.body.rows.slots.at(root));
        if (is<Id<Slot>>(value) && this.blame.recording.findings && packed(this.ledger, reach)) {
            const refusal = handoff(this.ledger, held, value, operation);
            if (refusal !== null) {
                this.blame.add(refusal);
                this.refused = true;
            }
        }
        this.discard(held, reach, operation);
        this.strike(held, reach, true, operation);
        if (is<Id<Slot>>(value) && !this.refused) {
            const waits = this.lasting && result;
            if (!waits) {
                this.admit(reach, value, operation);
            }
            if (waits || this.ledger.lasting(reach)) {
                this.keep(value, operation);
            }
        }
        if (reach.content.owned() && !this.refused) {
            this.handover.wrote(this.ledger, reach, operation);
        }
        if (!reach.content.owned() && !result) {
            fresh(this.ledger, held, reach);
        }
        appendRow(this.targets, move(reach));
    }

    private discard(this: mut<Loans>, held: mut<Lending>, reach: Reach, operation: OperationId): void {
        if (!reach.content.owned()) {
            return;
        }
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const region = rowAt(reach.ends, position).region;
            const cells = this.ledger.cleaned(held, region, reach.type);
            const root = this.ledger.rootOf(region);
            endUses(this.ledger, held, root, cells);
            if (!this.blame.useAll(this.ledger, held, cells, operation)) {
                this.refused = true;
            }
        }
    }

    private admit(this: mut<Loans>, reach: Reach, value: SlotId, operation: OperationId): void {
        let sibling: Misuse | null = null;
        const result = this.body.result;
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const end = rowAt(reach.ends, position);
            // What goes there is asked by `persist`.
            if (this.ledger.storage.stays(end.region)) {
                continue;
            }
            const root = this.ledger.rootOf(end.region);
            // A constructor also fills its object through a loan of a field, as in `this.items.add(item)`.
            const slot: Slot = this.body.rows.slots.at(root);
            const returned =
                isResult(slot) &&
                result !== null &&
                result.type.same(slot.type) &&
                !this.ledger.storage.behind(end.region);
            if (returned) {
                this.origins.prepare(this.ledger, root);
            }
            const cells = new Cells(this.ledger.storage, end.region, reach.type, reach.content.owned());
            for (let next: uint32 = 0; next < rowCount(this.moved); next += 1) {
                const support: SupportId = rowAt(this.moved, next);
                for (let row: uint32 = 0; row < this.ledger.supports.entryCount(support); row += 1) {
                    const entry = this.ledger.supports.entryAt(support, row);
                    const call = new Installation(entry, returned, reach.direct());
                    const found = this.origins.admits(this.ledger, call, end, cells, next);
                    if (found.same(admissionFits)) {
                        continue;
                    }
                    if (found.same(admissionInternal)) {
                        sibling = sibling ?? selfLoan(this.ledger, operation, entry, next);
                        continue;
                    }
                    if (found.same(admissionIndependent) && stored(this.handover, this.ledger, entry.region)) {
                        continue;
                    }
                    const site = filledAt(this.ledger, value, spanOf(this.ledger, operation));
                    // A loan that was made through the place itself cannot be put there, wherever it goes.
                    const cause =
                        returned || found.same(admissionIndependent) ? this.ledger.rootOf(entry.region) : root;
                    const related = declared(this.ledger, cause, site);
                    this.blame.add(Misuse.plain(issueORIGIN02, site, related));
                    this.refused = true;
                    return;
                }
            }
        }
        if (sibling !== null) {
            this.blame.add(sibling);
            this.refused = true;
        }
    }

    give(this: mut<Loans>, held: mut<Lending>, operation: OperationId, reports: mut<Reports>): boolean {
        if (this.refused) {
            return true;
        }
        const form = this.body.rows.operations.at(operation).operation;
        const result = resultOf(form);
        if (is<Parts>(form)) {
            if (is<Split>(form)) {
                halves(this.ledger, form, operation.position, this.moved);
            }
            divide(this.ledger, held, form, this.moved);
        } else if (rowCount(this.targets) !== 0) {
            const reach = popRow(this.targets);
            const row = this.body.rows.operations.at(operation).operation;
            const value = is<Write>(row) ? row.value : null;
            const by = is<Id<Slot>>(value) ? this.scopes.filler(value) : null;
            if (is<Id<Slot>>(value) && by !== null) {
                chosen(this.ledger, this.moved, reach, value, by);
            }
            install(this.ledger, held, this.moved, reach);
            if (result !== null) {
                this.fill(held, result, true);
            }
        } else if (result !== null) {
            this.fill(held, result, false);
        } else if (is<Call>(form) && this.ledger.evidence.launches(form.target)) {
            const refusal = launched(this.ledger, held, this.moved, operation);
            if (refusal !== null) {
                this.blame.add(refusal);
            }
        }
        observe(this.ledger, held, operation, true);
        return this.charge(operation, reports);
    }

    private fill(this: mut<Loans>, held: mut<Lending>, result: SlotId, before: boolean): void {
        if (this.ledger.storage.bare(result)) {
            return;
        }
        if (before) {
            fill(this.ledger, held, this.given, result, this.cells);
        } else {
            fill(this.ledger, held, this.moved, result, this.cells);
        }
    }

    leave(this: mut<Loans>, held: mut<Lending>, scope: ScopeId, edge: Edge, reports: mut<Reports>): boolean {
        const exit = new ScopeExit(scope, edge);
        return (
            !this.closing.leave(this.ledger, this.blame, held, exit, this.handover.crossings) ||
            this.charge(edge.operation, reports)
        );
    }

    spills(scope: ScopeId | null, operation: OperationId): boolean {
        return this.fallible.atPoint(scope, operation, this.ledger.point);
    }

    record(this: mut<Loans>, recording: Recording): void {
        this.blame.recording = recording;
        this.ledger.point = recording.point;
        this.ledger.observing = recording.facts ? recording.point : null;
        this.handover.active = recording.findings;
    }

    arrive(
        this: mut<Loans>,
        held: mut<Lending>,
        protect: OperationId,
        waiting: Departing,
        reports: mut<Reports>,
    ): boolean {
        const edge = waiting.edge;
        const slot = waiting.slot;
        if (edge !== null && slot !== null && !waiting.failing) {
            this.closing.wait(slot, edge.operation);
        }
        return true;
    }

    resume(
        this: mut<Loans>,
        held: mut<Lending>,
        protect: OperationId,
        waiting: Departing,
        reports: mut<Reports>,
    ): boolean {
        return true;
    }

    // The result was needed up to this point.
    abandon(
        this: mut<Loans>,
        held: mut<Lending>,
        scope: ScopeId,
        edge: Edge,
        slot: SlotId,
        reports: mut<Reports>,
    ): boolean {
        return !this.closing.abandon(this.ledger, this.blame, held, slot) || this.charge(edge.operation, reports);
    }

    lose(
        this: mut<Loans>,
        held: mut<Lending>,
        scope: ScopeId,
        edge: Edge,
        slot: SlotId,
        reports: mut<Reports>,
    ): boolean {
        const waits = this.ledger.records.waitsOnLoss(this.ledger.point);
        if (waits) {
            this.ledger.begin(edge.operation);
        }
        this.closing.lose(this.ledger, this.blame, held, slot, edge);
        if (waits) {
            suspend(this.ledger, held, this.handover.crossings, this.blame.endings);
            this.blame.certain(this.ledger, issueSUSPEND03, edge.operation);
        }
        return this.charge(edge.operation, reports);
    }

    end(key: Id<Region>): OperationId | null {
        return this.scopes.end(this.body.rows.slots.at(this.ledger.rootOf(key)).scope);
    }

    quit(this: mut<Loans>, held: mut<Lending>, scope: ScopeId, operation: OperationId, reports: mut<Reports>): boolean {
        this.ledger.begin(operation);
        this.closing.quit(this.ledger, held, scope, operation);
        return this.charge(operation, reports);
    }

    forget(
        this: mut<Loans>,
        held: mut<Lending>,
        scope: ScopeId,
        operation: OperationId,
        reports: mut<Reports>,
    ): boolean {
        this.ledger.begin(operation);
        this.closing.empty(this.ledger, held, scope);
        return this.charge(operation, reports) && this.quit(held, scope, operation, reports);
    }

    enter(this: mut<Loans>, held: mut<Lending>, choice: OperationId, taken: boolean): void {
        const slot = without(this.body, this.ledger.evidence, this.ledger.suppliers.fillers, choice, taken);
        if (slot === null) {
            return;
        }
        const cells = this.ledger.storage.ofSlot(slot);
        this.ledger.work += cells.count();
        this.ledger.clear(held, cells);
    }

    separations(this: mut<Loans>, reports: mut<Reports>): Arena<FieldCut> | null {
        return separateFields(this.ledger, this.blame.journal, reports);
    }

    finish(this: owned<Loans>): void {
        const empty = new UseEvidence();
        const uses = move(this.ledger.uses);
        this.ledger.uses = move(empty);
        this.handover.uses = move(uses);
    }

    mark(): uint32 {
        return this.blame.journal.count();
    }
    rewind(this: mut<Loans>, mark: uint32): void {
        this.blame.rewind(mark);
    }

    merge(this: mut<Loans>, key: Id<Region>, left: SupportId | null, right: SupportId | null): SupportId | null {
        return this.ledger.joined(key, left, right);
    }
}
