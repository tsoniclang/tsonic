import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import type { Body } from "../core/body.js";
import type { ClosureBuild } from "../core/build.js";
import { BuiltInTarget, type Call, SlotTarget, type Target, ValueTarget } from "../core/call.js";
import { type BodyId, type ExternalId, ExternalKey, InstanceKey } from "../core/key.js";
import type { OperationId } from "../core/operation.js";
import type { Taken } from "../core/place.js";
import { CaptureSlot, InputSlot, Slot, type SlotId } from "../core/slot.js";
import { issueORIGIN02 } from "../diagnostics/codes.js";
import type { RegionId } from "../flow/regions.js";
import { type borrow, is, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { Span } from "../source/span.js";
import type { TypeId } from "../types/type-rows.js";
import type { Ledger, Lending } from "./access.js";
import { declared, spanOf } from "./blame.js";
import { calleeOf, inputOf } from "./course.js";
import { captureNumber, type DemandId, type Demands, ownerOf, partKept } from "./demands.js";
import type { Evidence } from "./evidence.js";
import type { Handover } from "./handover.js";
import { Misuse } from "./journal.js";
import type { SupportId } from "./supports.js";

// Everything that the loans inside of a value refer to, directly or through other loans. Each region is there once.
class Contents {
    rows: List<RegionId>;
    private known: PairIndex;

    constructor() {
        this.rows = createList<RegionId>();
        this.known = new PairIndex();
    }

    private entries(this: mut<Contents>, ledger: Ledger, support: SupportId): void {
        for (let position: uint32 = 0; position < ledger.supports.entryCount(support); position += 1) {
            const region = ledger.supports.entryAt(support, position).region;
            if (this.known.insert(region.position, 0, 0) === null) appendRow(this.rows, region);
        }
    }

    private inside(this: mut<Contents>, ledger: mut<Ledger>, held: Lending, region: RegionId): void {
        const type = ledger.storage.typeOf(region);
        if (type === null) return;
        for (let position: uint32 = 0; position < ledger.evidence.loanCount(type); position += 1) {
            const cell = ledger.storage.position(region, type, position);
            const support = ledger.supportOf(held, cell);
            this.entries(ledger, support);
        }
    }

    read(this: mut<Contents>, ledger: mut<Ledger>, held: Lending, slot: SlotId): void {
        const row: Slot = ledger.body.rows.slots.at(slot);
        const region = ledger.storage.slot(slot);
        if (row.content.owned()) this.inside(ledger, held, region);
        else {
            // The loan itself ends with the call.
            const cell = ledger.storage.cell(region);
            const loan = ledger.supportOf(held, cell);
            for (let position: uint32 = 0; position < ledger.supports.entryCount(loan); position += 1) {
                const target = ledger.supports.entryAt(loan, position).region;
                ledger.storage.know(target, row.type);
                this.inside(ledger, held, target);
            }
        }
        for (let position: uint32 = 0; position < rowCount(this.rows); position += 1) {
            const region: RegionId = rowAt(this.rows, position);
            this.inside(ledger, held, region);
        }
        ledger.work += rowCount(this.rows);
    }
}

// The input that has brought the loan to this region inside of it. Null if the region is storage of this body or of what
// an input refers to itself.
function source(ledger: Ledger, region: RegionId): uint32 | null {
    const slot: Slot = ledger.body.rows.slots.at(ledger.rootOf(region));
    const role = slot.role;
    let targets: uint32 = 0;
    let at: RegionId | null = region;
    while (at !== null) {
        const row = ledger.storage.regions.at(at);
        if (row.refers()) targets += 1;
        at = row.parent;
    }
    const least: uint32 = slot.content.owned() ? 1 : 2;
    if (targets < least) return null;
    if (is<InputSlot>(role)) return role.position;
    return is<CaptureSlot>(role) ? captureNumber(role.position) : null;
}

// Somebody keeps a loan of this region: this body, or `callee` if it does. False if that is a finding of this body.
function keep(handover: mut<Handover>, ledger: Ledger, region: RegionId, callee: DemandId | null, by: OperationId): boolean {
    const input = source(ledger, region);
    if (input === null) {
        const site = ledger.evidence.filled(ledger.body.rows.operations.at(by).origin);
        const related = declared(ledger, ledger.rootOf(region), site);
        handover.refuse(callee, by, new Misuse(issueORIGIN02, site, related));
        return false;
    }
    const own = handover.demands.node(handover.owner, input, partKept);
    if (callee === null) handover.demands.mark(own);
    else handover.demands.pass(callee, own);
    return true;
}

// The value goes to a place that outlives the call.
export function persist(handover: mut<Handover>, ledger: Ledger, loans: List<SupportId>, value: SlotId, operation: OperationId): boolean {
    if (!handover.active) return true;
    const by = ledger.scopes.filler(value) ?? operation;
    for (let position: uint32 = 0; position < rowCount(loans); position += 1) {
        const support = rowAt(loans, position);
        for (let next: uint32 = 0; next < ledger.supports.entryCount(support); next += 1) {
            if (!keep(handover, ledger, ledger.supports.entryAt(support, next).region, null, by)) return false;
        }
    }
    return true;
}

function given(handover: mut<Handover>, ledger: mut<Ledger>, held: Lending, slot: SlotId, callee: DemandId | null): void {
    const by = ledger.scopes.filler(slot);
    if (by === null) return;
    let contents = new Contents();
    contents.read(ledger, held, slot);
    for (let position: uint32 = 0; position < rowCount(contents.rows); position += 1) {
        if (!keep(handover, ledger, rowAt(contents.rows, position), callee, by)) return;
    }
}

// Whether the origins of the result name every loan of an owned input.
function covered(evidence: Evidence, target: Target | null, callee: TypeId | null, input: uint32, type: TypeId): boolean {
    const promises = evidence.promiseCount(target, callee);
    for (let position: uint32 = 0; position < evidence.loanCount(type); position += 1) {
        let found = false;
        for (let next: uint32 = 0; next < promises; next += 1) {
            const row = evidence.promise(target, callee, next);
            const source = row.source;
            if (row.input === input && source !== null && source === position) found = true;
        }
        if (!found) return false;
    }
    return true;
}

// A contract says what is kept.
function asked(handover: mut<Handover>, ledger: mut<Ledger>, held: Lending, row: Call): void {
    for (let position: uint32 = 0; position < row.inputs.count; position += 1) {
        const value = inputOf(ledger.body, row, position);
        if (is<Id<Slot>>(value) && ledger.evidence.keeps(row.target, position)) given(handover, ledger, held, value, null);
    }
}

// A sequence keeps everything that it was called with, from its start on.
export function started(handover: mut<Handover>, ledger: mut<Ledger>, operation: OperationId): void {
    if (!handover.active || !handover.first(operation)) return;
    const body: borrow<Body> = ledger.body;
    for (let position: uint32 = 0; position < body.inputs.count; position += 1) {
        const id = body.rows.pool.at(body.inputs, position);
        const slot: Slot = body.rows.slots.at(id);
        if (!slot.content.owned()) continue;
        for (let next: uint32 = 0; next < ledger.evidence.loanCount(slot.type); next += 1) {
            // Only the caller knows what is inside of a function or of an interface value.
            if (ledger.evidence.loan(slot.type, next).access.owned()) {
                const own = handover.demands.node(handover.owner, position, partKept);
                handover.demands.mark(own);
                continue;
            }
            const site = declared(ledger, id, ledger.evidence.routine());
            handover.refuse(null, operation, new Misuse(issueORIGIN02, site, spanOf(ledger, operation)));
            return;
        }
    }
}

// What a call does with the loans in its inputs.
export function passed(handover: mut<Handover>, ledger: mut<Ledger>, held: Lending, row: Call): void {
    if (!handover.active) return;
    const target = row.target;
    let body: BodyId | null = null;
    if (is<Id<InstanceKey>>(target)) body = target;
    else if (is<ValueTarget>(target)) body = target.known;
    else if (!is<SlotTarget>(target)) {
        if (is<Id<ExternalKey> | BuiltInTarget>(target)) asked(handover, ledger, held, row);
        return;
    }
    const callee = calleeOf(ledger.body, row);
    for (let position: uint32 = 0; position < row.inputs.count; position += 1) {
        const value = inputOf(ledger.body, row, position);
        if (!is<Id<Slot>>(value) || ledger.storage.bare(value)) continue;
        if (body !== null) {
            const node = handover.demands.node(ownerOf(body), position, partKept);
            given(handover, ledger, held, value, node);
            continue;
        }
        // The type does not say that the function keeps a value. A function that keeps something behind a loan never gets
        // such a type.
        const slot: Slot = ledger.body.rows.slots.at(value);
        if (!slot.content.owned() || covered(ledger.evidence, target, callee, position, slot.type)) continue;
        given(handover, ledger, held, value, null);
    }
}

// A caller of the value cannot know that the function keeps something.
export function convert(demands: mut<Demands>, evidence: Evidence, body: BodyId | ExternalId, type: TypeId, site: Span): void {
    for (let position: uint32 = 0; position < evidence.inputCount(type); position += 1) {
        const input = evidence.input(type, position);
        if (evidence.loanCount(input.type) === 0) continue;
        if (input.access.owned() && !covered(evidence, null, type, position, input.type)) continue;
        const misuse = new Misuse(issueORIGIN02, site, evidence.parameter(body, position));
        if (!is<Id<ExternalKey>>(body)) {
            const node = demands.node(ownerOf(body), position, partKept);
            demands.refuse(node, misuse, null);
        } else if (evidence.keeps(body, position)) demands.refuse(null, misuse, null);
    }
}

// The closure gets its captures when it is made.
export function enclosed(handover: mut<Handover>, ledger: mut<Ledger>, held: Lending, row: ClosureBuild, operation: OperationId): void {
    if (!handover.active) return;
    for (let position: uint32 = 0; position < row.captures.count; position += 1) {
        const value: Taken = ledger.body.rows.captures.at(ledger.body.rows.pool.at(row.captures, position)).value;
        if (!is<Id<Slot>>(value)) continue;
        const node = handover.demands.node(ownerOf(row.body), captureNumber(position), partKept);
        given(handover, ledger, held, value, node);
    }
    if (!handover.first(operation)) return;
    const type = ledger.body.rows.slots.at(row.result).type;
    convert(handover.demands, ledger.evidence, row.body, type, spanOf(ledger, operation));
}
