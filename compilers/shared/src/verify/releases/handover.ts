import { MachineTarget } from "../../core/operations/machine.js";
import { UseEvidence } from "../places/chains.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Capture, ClosureBuild } from "../../core/operations/build.js";
import { bodyOfTarget, type Call } from "../../core/operations/call.js";
import type { ExternalKey } from "../../core/storage/key.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Taken } from "../../core/storage/place.js";
import { CaptureSlot, InputSlot, Slot, type SlotId } from "../../core/storage/slot.js";
import type { DiagnosticCode } from "../../diagnostics/detail.js";
import { issueDROP03, issueFINISH03 } from "../../diagnostics/codes.js";
import type { RegionId } from "../../flow/regions.js";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { Reach } from "../state/entries.js";
import type { Ledger } from "../places/access.js";
import { Crossings } from "../effects/crossings.js";
import { dutyFinish, type Evidence } from "../state/evidence.js";
import {
    captureNumber,
    closureOwner,
    type DemandId,
    type Demands,
    type Owner,
    ownerOf,
    partBehind,
    partFirst,
    partKept,
    partLoan,
} from "../places/demands.js";
import { Misuse } from "../places/journal.js";
import type { Lending, SupportId } from "../state/supports.js";
import type { Threads } from "../obligations/threads.js";
import type { TypeId } from "../../types/rows/type-rows.js";

// A region that a function gets, and which part of its input that is.
class Exposed implements ImplicitlyCopyable {
    readonly part: uint32;
    readonly region: RegionId;

    constructor(part: uint32, region: RegionId) {
        this.part = part;
        this.region = region;
    }
}

// Everything that somebody can change with one input. Each region is there once for each part.
class Exposure {
    rows: List<Exposed>;
    private known: PairIndex;

    constructor() {
        this.rows = createList<Exposed>();
        this.known = new PairIndex();
    }

    private add(this: mut<Exposure>, part: uint32, region: RegionId): void {
        if (this.known.insert(part, region.position, 0) === null) {
            appendRow(this.rows, new Exposed(part, region));
        }
    }

    private entries(this: mut<Exposure>, ledger: Ledger, support: SupportId, part: uint32): void {
        for (let position: uint32 = 0; position < ledger.supports.entryCount(support); position += 1) {
            const entry = ledger.supports.entryAt(support, position);
            if (entry.access.changes) {
                this.add(part, entry.region);
            }
        }
    }

    // The loan in the slot itself. The type says which places inside of something it can refer to.
    private lent(this: mut<Exposure>, ledger: mut<Ledger>, support: SupportId, type: TypeId): void {
        for (let position: uint32 = 0; position < ledger.supports.entryCount(support); position += 1) {
            const entry = ledger.supports.entryAt(support, position);
            if (entry.access.changes) {
                this.add(partLoan, ledger.storage.typed(entry.region, type));
            }
        }
    }

    private positions(
        this: mut<Exposure>,
        ledger: mut<Ledger>,
        held: Lending,
        place: RegionId,
        first: uint32 | null,
    ): void {
        const region = ledger.storage.regions.base(place);
        const type = ledger.storage.typeOf(region);
        if (type === null) {
            // Loans of several types are behind it.
            if (!ledger.storage.regions.at(region).refers()) {
                return;
            }
            const target = ledger.storage.target(region);
            if (first === null && !this.nested(ledger, region)) {
                this.add(partBehind, target);
            }
            return;
        }
        for (let position: uint32 = 0; position < ledger.evidence.loanCount(type); position += 1) {
            if (ledger.evidence.loan(type, position).access.read()) {
                continue;
            }
            const cell = ledger.storage.position(region, type, position);
            const support = ledger.supportOf(held, cell);
            this.entries(ledger, support, first === null ? partBehind : first + position);
        }
    }

    // The region is a target of a target, so one more adds nothing.
    private nested(ledger: Ledger, region: RegionId): boolean {
        const parent = ledger.storage.regions.at(region).parent;
        return parent !== null && ledger.storage.regions.at(parent).refers();
    }

    read(this: mut<Exposure>, ledger: mut<Ledger>, held: Lending, slot: SlotId): void {
        const region = ledger.storage.slot(slot);
        const content = ledger.body.rows.slots.at(slot).content;
        if (content.owned()) {
            this.positions(ledger, held, region, partFirst);
        } else if (content.mutable()) {
            const cell = ledger.storage.cell(region);
            const support = ledger.supportOf(held, cell);
            const type = ledger.body.rows.slots.at(slot).type;
            this.lent(ledger, support, type);
        }
        for (let position: uint32 = 0; position < rowCount(this.rows); position += 1) {
            const next = rowAt(this.rows, position).region;
            this.positions(ledger, held, next, null);
        }
        ledger.work += rowCount(this.rows);
    }
}

// What one body does to the whole of what it has got. A round of a loop only adds to it.
export class Handover {
    readonly owner: Owner;
    demands: mut<Demands, demands>;
    threads: mut<Threads, threads>;
    // The findings that are recorded already, by the called share and the operation.
    private refused: PairIndex;
    private kept: PairIndex;
    readonly request: Span | null;
    crossings: Crossings;
    uses: UseEvidence;
    // False in a walk that only gives facts.
    active: boolean;

    constructor(owner: Owner, demands: mut<Demands>, threads: mut<Threads>, request: Span | null) {
        this.request = request;
        this.owner = owner;
        this.demands = demands;
        this.threads = threads;
        this.refused = new PairIndex();
        this.kept = new PairIndex();
        this.crossings = new Crossings();
        this.uses = new UseEvidence();
        this.active = true;
    }

    // False if the operation was here in an earlier round.
    first(this: mut<Handover>, operation: OperationId): boolean {
        return this.kept.insert(0xffff_ffff, operation.position, 0) === null;
    }

    // The body keeps the loans inside of this input, and its callers have to know it. Only they know what is inside of a
    // function, of an interface value or of a type argument. False if the declaration of the function shows a loan there.
    keepsInput(this: mut<Handover>, evidence: Evidence, input: uint32, type: TypeId): boolean {
        for (let next: uint32 = 0; next < evidence.loanCount(type); next += 1) {
            if (!evidence.loan(type, next).access.owned() && this.request === null) {
                return false;
            }
        }
        if (this.active && evidence.loanCount(type) !== 0) {
            const own = this.demands.node(this.owner, input, partKept);
            this.demands.mark(own);
        }
        return true;
    }

    // Somebody keeps a loan that `by` has put into an input: this body, or `callee` if it does.
    refuse(this: mut<Handover>, callee: DemandId | null, by: OperationId, finding: Misuse): void {
        const key: uint32 = callee === null ? 0 : callee.position + 1;
        if (this.kept.insert(key, by.position, 0) === null) {
            this.demands.refuse(callee, finding, this.request);
        }
    }

    // The function does it by itself, or `callee` does it if it replaces its share.
    private record(
        this: mut<Handover>,
        ledger: mut<Ledger>,
        place: RegionId,
        callee: DemandId | null,
        by: OperationId,
    ): void {
        const region = wholeOf(ledger, place);
        if (!this.active || region === null) {
            return;
        }
        const code = receiver(ledger, region);
        if (code !== null) {
            const key: uint32 = callee === null ? 0 : callee.position + 1;
            if (this.refused.insert(key, by.position, 0) === null) {
                this.demands.refuse(callee, Misuse.plain(code, siteOf(ledger, by), ledger.evidence.routine()), null);
            }
        }
        const share = this.share(ledger, region);
        if (share === null) {
            return;
        }
        if (callee === null) {
            this.demands.mark(share);
        } else {
            this.demands.pass(callee, share);
        }
    }

    // Null if the region is not the whole of something that the caller has lent.
    private share(this: mut<Handover>, ledger: mut<Ledger>, region: RegionId): DemandId | null {
        const row = ledger.storage.regions.at(region);
        const cell = row.parent;
        if (cell === null || !row.refers()) {
            return null;
        }
        const root = ledger.rootOf(region);
        const slot: Slot = ledger.body.rows.slots.at(root);
        const role = slot.role;
        let input: uint32 = 0;
        if (is<InputSlot>(role)) {
            input = role.position;
        } else if (is<CaptureSlot>(role)) {
            input = captureNumber(role.position);
        } else {
            return null;
        }
        if (ledger.storage.behind(cell)) {
            return this.demands.node(this.owner, input, partBehind);
        }
        if (!slot.content.owned()) {
            return this.demands.node(this.owner, input, partLoan);
        }
        const base = ledger.storage.slot(root);
        for (let position: uint32 = 0; position < ledger.evidence.loanCount(slot.type); position += 1) {
            if (!ledger.storage.position(base, slot.type, position).same(cell)) {
                continue;
            }
            return this.demands.node(this.owner, input, partFirst + position);
        }
        return null;
    }

    // Nobody can replace a value that has to be finished. The write itself is refused.
    wrote(this: mut<Handover>, ledger: mut<Ledger>, reach: Reach, operation: OperationId): void {
        if (ledger.evidence.duty(reach.type).same(dutyFinish)) {
            return;
        }
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const region = rowAt(reach.ends, position).region;
            this.record(ledger, region, null, operation);
        }
    }

    called(this: mut<Handover>, ledger: mut<Ledger>, held: Lending, row: Call): void {
        const target = row.target;
        const body = bodyOfTarget(target);
        const owner = body === null ? null : ownerOf(body);
        const asked = is<Id<ExternalKey> | MachineTarget>(target);
        for (let position: uint32 = 0; position < row.inputs.count; position += 1) {
            const value: Taken = ledger.body.rows.taken.at(ledger.body.rows.pool.at(row.inputs, position));
            if (
                !is<Id<Slot>>(value) ||
                ledger.storage.bare(value) ||
                (asked && !ledger.evidence.replaces(target, position))
            ) {
                continue;
            }
            this.give(ledger, held, value, owner, position);
        }
    }

    captured(this: mut<Handover>, ledger: mut<Ledger>, held: Lending, row: ClosureBuild): void {
        for (let position: uint32 = 0; position < row.captures.count; position += 1) {
            const capture: Capture = ledger.body.rows.captures.at(ledger.body.rows.pool.at(row.captures, position));
            this.give(ledger, held, capture.value, closureOwner(row.body), captureNumber(position));
        }
    }

    // Without an owner nobody knows what happens to it.
    private give(
        this: mut<Handover>,
        ledger: mut<Ledger>,
        held: Lending,
        slot: SlotId,
        owner: Owner | null,
        input: uint32,
    ): void {
        let exposure = new Exposure();
        exposure.read(ledger, held, slot);
        const filler = ledger.scopes.filler(slot);
        if (filler === null) {
            throw new Error("The slot given away has no operation that filled it");
        }
        for (let position: uint32 = 0; position < rowCount(exposure.rows); position += 1) {
            const row = rowAt(exposure.rows, position);
            const callee = owner === null ? null : this.demands.node(owner, input, row.part);
            this.record(ledger, row.region, callee, filler);
        }
    }
}

// A place somewhere inside of a region can be the whole region, but only if the types say so.
function wholeOf(ledger: Ledger, region: RegionId): RegionId | null {
    if (!ledger.storage.loose(region)) {
        return region;
    }
    const base = ledger.storage.regions.base(region);
    const type = ledger.storage.typeOf(base);
    const seen = ledger.storage.typeOf(region);
    return type === null || seen === null || ledger.evidence.fits(type, seen) ? base : null;
}

// What a hook gets with `this`, and the value that a finish method owns.
function receiver(ledger: Ledger, region: RegionId): DiagnosticCode | null {
    const role = ledger.body.rows.slots.at(ledger.rootOf(region)).role;
    if (!is<InputSlot>(role) || role.position !== 0) {
        return null;
    }
    const row = ledger.storage.regions.at(region);
    if (row.depth === 0) {
        return ledger.evidence.terminal() ? issueFINISH03 : null;
    }
    return row.depth === 1 && row.refers() && ledger.evidence.hook() ? issueDROP03 : null;
}

function siteOf(ledger: Ledger, operation: OperationId): Span {
    return ledger.evidence.root(ledger.body.rows.operations.at(operation).origin);
}
