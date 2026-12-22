import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import type { Capture, ClosureBuild } from "../core/build.js";
import { BuiltInTarget, type Call } from "../core/call.js";
import type { ExternalKey, InstanceKey } from "../core/key.js";
import type { OperationId } from "../core/operation.js";
import type { Taken } from "../core/place.js";
import { CaptureSlot, InputSlot, Slot, type SlotId } from "../core/slot.js";
import type { DiagnosticCode } from "../diagnostics/detail.js";
import { issueDROP03, issueFINISH03 } from "../diagnostics/codes.js";
import type { RegionId } from "../flow/regions.js";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { Span } from "../source/span.js";
import type { Ledger, Lending, Reach } from "./access.js";
import { Misuse } from "./journal.js";
import { captureNumber, closureOwner, instanceOwner, type Owner, type Replacements, shareBehind, shareFirst,
    type ShareId, shareLoan } from "./replacement.js";
import type { SupportId } from "./supports.js";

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
        if (this.known.insert(part, region.position, 0) === null) appendRow(this.rows, new Exposed(part, region));
    }

    private entries(this: mut<Exposure>, ledger: Ledger, support: SupportId, part: uint32): void {
        for (let position: uint32 = 0; position < ledger.supports.entryCount(support); position += 1) {
            const entry = ledger.supports.entryAt(support, position);
            if (entry.changes) this.add(part, entry.region);
        }
    }

    private positions(this: mut<Exposure>, ledger: mut<Ledger>, held: Lending, region: RegionId, first: uint32 | null): void {
        const type = ledger.storage.typeOf(region);
        if (type === null) {
            // Loans of several types are behind it.
            if (!ledger.storage.regions.at(region).refers() || !ledger.storage.behind(region)) return;
            const target = ledger.storage.target(region);
            if (first === null && !this.nested(ledger, region)) this.add(shareBehind, target);
            return;
        }
        for (let position: uint32 = 0; position < ledger.evidence.loanCount(type); position += 1) {
            if (ledger.evidence.loan(type, position).access.read()) continue;
            const cell = ledger.storage.position(region, type, position);
            const support = ledger.supportOf(held, cell);
            this.entries(ledger, support, first === null ? shareBehind : first + position);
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
        if (content.owned()) this.positions(ledger, held, region, shareFirst);
        else if (content.mutable()) {
            const cell = ledger.storage.cell(region);
            const support = ledger.supportOf(held, cell);
            this.entries(ledger, support, shareLoan);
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
    private readonly owner: Owner;
    private replacements: mut<Replacements, replacements>;
    // The findings that are recorded already, by the called share and the operation.
    private refused: PairIndex;
    // False in a walk that only gives facts.
    active: boolean;

    constructor(owner: Owner, replacements: mut<Replacements>) {
        this.owner = owner;
        this.replacements = replacements;
        this.refused = new PairIndex();
        this.active = true;
    }

    // The function does it by itself, or `callee` does it if it replaces its share.
    private record(this: mut<Handover>, ledger: mut<Ledger>, region: RegionId, callee: ShareId | null, by: OperationId): void {
        if (!this.active) return;
        const code = receiver(ledger, region);
        if (code !== null) {
            const key: uint32 = callee === null ? 0 : callee.position + 1;
            if (this.refused.insert(key, by.position, 0) === null) {
                this.replacements.refuse(callee, new Misuse(code, siteOf(ledger, by), ledger.evidence.routine()));
            }
        }
        const share = this.share(ledger, region);
        if (share === null) return;
        if (callee === null) this.replacements.replace(share);
        else this.replacements.pass(callee, share);
    }

    // Null if the region is not the whole of something that the caller has lent.
    private share(this: mut<Handover>, ledger: mut<Ledger>, region: RegionId): ShareId | null {
        const row = ledger.storage.regions.at(region);
        const cell = row.parent;
        if (cell === null || !row.refers()) return null;
        const root = ledger.rootOf(region);
        const slot: Slot = ledger.body.rows.slots.at(root);
        const role = slot.role;
        let input: uint32 = 0;
        if (is<InputSlot>(role)) input = role.position;
        else if (is<CaptureSlot>(role)) input = captureNumber(role.position);
        else return null;
        if (ledger.storage.behind(cell)) return this.replacements.share(this.owner, input, shareBehind);
        if (!slot.content.owned()) return this.replacements.share(this.owner, input, shareLoan);
        const base = ledger.storage.slot(root);
        for (let position: uint32 = 0; position < ledger.evidence.loanCount(slot.type); position += 1) {
            if (!ledger.storage.position(base, slot.type, position).same(cell)) continue;
            return this.replacements.share(this.owner, input, shareFirst + position);
        }
        return null;
    }

    wrote(this: mut<Handover>, ledger: mut<Ledger>, reach: Reach, operation: OperationId): void {
        for (let position: uint32 = 0; position < rowCount(reach.ends); position += 1) {
            const region = rowAt(reach.ends, position).region;
            this.record(ledger, region, null, operation);
        }
    }

    called(this: mut<Handover>, ledger: mut<Ledger>, held: Lending, row: Call): void {
        const target = row.target;
        const owner = is<Id<InstanceKey>>(target) ? instanceOwner(target) : null;
        const asked = is<Id<ExternalKey> | BuiltInTarget>(target);
        for (let position: uint32 = 0; position < row.inputs.count; position += 1) {
            const value: Taken = ledger.body.rows.taken.at(ledger.body.rows.pool.at(row.inputs, position));
            if (!is<Id<Slot>>(value) || (asked && !ledger.evidence.replaces(target, position))) continue;
            this.give(ledger, held, value, owner, position);
        }
    }

    captured(this: mut<Handover>, ledger: mut<Ledger>, held: Lending, row: ClosureBuild): void {
        for (let position: uint32 = 0; position < row.captures.count; position += 1) {
            const capture: Capture = ledger.body.rows.captures.at(ledger.body.rows.pool.at(row.captures, position));
            const value: Taken = capture.value;
            if (is<Id<Slot>>(value)) this.give(ledger, held, value, closureOwner(row.body), captureNumber(position));
        }
    }

    // Without an owner nobody knows what happens to it.
    private give(this: mut<Handover>, ledger: mut<Ledger>, held: Lending, slot: SlotId, owner: Owner | null, input: uint32): void {
        let exposure = new Exposure();
        exposure.read(ledger, held, slot);
        const filler = ledger.scopes.filler(slot);
        if (filler === null) return;
        for (let position: uint32 = 0; position < rowCount(exposure.rows); position += 1) {
            const row = rowAt(exposure.rows, position);
            const callee = owner === null ? null : this.replacements.share(owner, input, row.part);
            this.record(ledger, row.region, callee, filler);
        }
    }
}

// What a hook gets with `this`, and the value that a finish method owns.
function receiver(ledger: Ledger, region: RegionId): DiagnosticCode | null {
    const role = ledger.body.rows.slots.at(ledger.rootOf(region)).role;
    if (!is<InputSlot>(role) || role.position !== 0) return null;
    const row = ledger.storage.regions.at(region);
    if (row.depth === 0) return ledger.evidence.terminal() ? issueFINISH03 : null;
    return row.depth === 1 && row.refers() && ledger.evidence.hook() ? issueDROP03 : null;
}

function siteOf(ledger: Ledger, operation: OperationId): Span {
    return ledger.evidence.root(ledger.body.rows.operations.at(operation).origin);
}
