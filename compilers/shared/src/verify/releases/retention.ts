import { MachineTarget } from "../../core/operations/machine.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Body } from "../../core/bodies/body.js";
import type { ClosureBuild } from "../../core/operations/build.js";
import { bodyOfTarget, type Call, SlotTarget, type Target, ValueTarget } from "../../core/operations/call.js";
import { type BodyId, type ExternalId, ExternalKey, type InstanceId, InstanceKey } from "../../core/storage/key.js";
import type { OperationId } from "../../core/operations/operation.js";
import { CaptureSlot, InputSlot, Slot, type SlotId } from "../../core/storage/slot.js";
import { issueORIGIN02 } from "../../diagnostics/codes.js";
import type { RegionId } from "../../flow/regions.js";
import { type borrow, Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Ledger } from "../places/access.js";
import { declared, spanOf } from "../obligations/blame.js";
import { calleeOf, inputOf } from "../effects/course.js";
import { captureNumber, type DemandId, type Demands, ownerOf, partKept } from "../places/demands.js";
import type { Evidence } from "../state/evidence.js";
import type { Handover } from "./handover.js";
import { Misuse } from "../places/journal.js";
import type { Records } from "../places/records.js";
import type { Lending, SupportId } from "../state/supports.js";
import { declaration } from "../obligations/threads.js";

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
            if (this.known.insert(region.position, 0, 0) === null) {
                appendRow(this.rows, region);
            }
        }
    }

    private inside(this: mut<Contents>, ledger: mut<Ledger>, held: Lending, region: RegionId): void {
        const base = ledger.storage.regions.base(region);
        const type = ledger.storage.typeOf(base);
        // An input has brought loans of several types there. The region itself names it.
        if (type === null) {
            return;
        }
        const cells = ledger.storage.all(base, type, true);
        for (let position: uint32 = 0; position < cells.count(); position += 1) {
            const support = ledger.supportOf(held, cells.at(position));
            this.entries(ledger, support);
        }
    }

    read(this: mut<Contents>, ledger: mut<Ledger>, held: Lending, slot: SlotId): void {
        const row: Slot = ledger.body.rows.slots.at(slot);
        const region = ledger.storage.slot(slot);
        if (row.content.owned()) {
            this.inside(ledger, held, region);
        } else {
            // The loan itself ends with the call.
            const cell = ledger.storage.cell(region);
            const loan = ledger.supportOf(held, cell);
            for (let position: uint32 = 0; position < ledger.supports.entryCount(loan); position += 1) {
                const target = ledger.storage.typed(ledger.supports.entryAt(loan, position).region, row.type);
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
        if (row.refers()) {
            targets += 1;
        }
        at = row.parent;
    }
    const least: uint32 = slot.content.owned() ? 1 : 2;
    if (targets < least) {
        return null;
    }
    if (is<InputSlot>(role)) {
        return role.position;
    }
    return is<CaptureSlot>(role) ? captureNumber(role.position) : null;
}

// Somebody keeps a loan of this region: this body, or `callee` if it does. False if that is a finding of this body.
function keep(
    handover: mut<Handover>,
    ledger: Ledger,
    region: RegionId,
    callee: DemandId | null,
    by: OperationId,
): boolean {
    const input = source(ledger, region);
    if (input === null) {
        const site = ledger.evidence.filled(ledger.body.rows.operations.at(by).origin);
        const related = declared(ledger, ledger.rootOf(region), site);
        handover.refuse(callee, by, Misuse.plain(issueORIGIN02, site, related));
        return false;
    }
    const own = handover.demands.node(handover.owner, input, partKept);
    if (callee === null) {
        handover.demands.mark(own);
    } else {
        handover.demands.pass(callee, own);
    }
    return true;
}

// The loan goes to a place behind an input. False if the caller cannot promise that it brings none: this body has made it, or
// the declaration of the input shows it.
export function stored(handover: mut<Handover>, ledger: Ledger, region: RegionId): boolean {
    const input = source(ledger, region);
    if (input === null) {
        return false;
    }
    const type: TypeId = ledger.body.rows.slots.at(ledger.rootOf(region)).type;
    return handover.keepsInput(ledger.evidence, input, type);
}

// The value goes to a place that outlives the call.
export function persist(
    handover: mut<Handover>,
    ledger: Ledger,
    loans: List<SupportId>,
    value: SlotId,
    operation: OperationId,
): boolean {
    if (!handover.active) {
        return true;
    }
    const by = ledger.scopes.filler(value) ?? operation;
    for (let position: uint32 = 0; position < rowCount(loans); position += 1) {
        const support = rowAt(loans, position);
        for (let next: uint32 = 0; next < ledger.supports.entryCount(support); next += 1) {
            if (!keep(handover, ledger, ledger.supports.entryAt(support, next).region, null, by)) {
                return false;
            }
        }
    }
    return true;
}

function given(
    handover: mut<Handover>,
    ledger: mut<Ledger>,
    held: Lending,
    slot: SlotId,
    callee: DemandId | null,
): void {
    const by = ledger.scopes.filler(slot);
    if (by === null) {
        throw new Error("The slot given away has no operation that filled it");
    }
    let contents = new Contents();
    contents.read(ledger, held, slot);
    for (let position: uint32 = 0; position < rowCount(contents.rows); position += 1) {
        if (!keep(handover, ledger, rowAt(contents.rows, position), callee, by)) {
            return;
        }
    }
}

// Whether the origins of the result name every loan of an owned input.
function covered(
    evidence: Evidence,
    target: Target | null,
    callee: TypeId | null,
    input: uint32,
    type: TypeId,
): boolean {
    const promises = evidence.promiseCount(target, callee);
    for (let position: uint32 = 0; position < evidence.loanCount(type); position += 1) {
        let found = false;
        for (let next: uint32 = 0; next < promises; next += 1) {
            const row = evidence.promise(target, callee, next);
            const source = row.source;
            if (row.input === input && source !== null && source === position) {
                found = true;
            }
        }
        if (!found) {
            return false;
        }
    }
    return true;
}

// A contract says what is kept.
function asked(handover: mut<Handover>, ledger: mut<Ledger>, held: Lending, row: Call): void {
    for (let position: uint32 = 0; position < row.inputs.count; position += 1) {
        const value = inputOf(ledger.body, row, position);
        if (is<Id<Slot>>(value) && ledger.evidence.keeps(row.target, position)) {
            given(handover, ledger, held, value, null);
        }
    }
}

// Start runs once before the statements. A sequence keeps every input, all of them owned.
export function started(handover: mut<Handover>, ledger: mut<Ledger>, operation: OperationId): void {
    const body: borrow<Body> = ledger.body;
    for (let position: uint32 = 0; position < body.inputs.count; position += 1) {
        const id = body.rows.pool.at(body.inputs, position);
        const slot: Slot = body.rows.slots.at(id);
        if (handover.keepsInput(ledger.evidence, position, slot.type)) {
            continue;
        }
        const site = declared(ledger, id, ledger.evidence.routine());
        handover.refuse(null, operation, Misuse.plain(issueORIGIN02, site, spanOf(ledger, operation)));
    }
}

// A body that waits keeps each input whose loans it still needs after a suspension. A sequence has kept all of them already.
export function crossed(handover: mut<Handover>, records: Records): void {
    if (records.evidence.form().yields) {
        return;
    }
    for (let row: uint32 = 0; row < handover.crossings.count(); row += 1) {
        const crossing = handover.crossings.at(row);
        const cut = crossing.cut;
        const input = crossing.input;
        const slot = records.body.rows.pool.at(records.body.inputs, input);
        const type = records.body.rows.slots.at(slot).type;
        if (handover.keepsInput(records.evidence, input, type)) {
            continue;
        }
        const site = declaration(records, slot);
        handover.refuse(null, cut, Misuse.plain(issueORIGIN02, site, records.span(cut)));
    }
}

// What a call does with the loans in its inputs.
export function passed(handover: mut<Handover>, ledger: mut<Ledger>, held: Lending, row: Call): void {
    if (!handover.active) {
        return;
    }
    const target = row.target;
    if (is<Id<ExternalKey> | MachineTarget>(target)) {
        asked(handover, ledger, held, row);
    }
    if (!is<Id<InstanceKey> | ValueTarget | SlotTarget>(target)) {
        return;
    }
    const body = bodyOfTarget(row.target);
    const callee = calleeOf(ledger.body, row);
    for (let position: uint32 = 0; position < row.inputs.count; position += 1) {
        const value = inputOf(ledger.body, row, position);
        if (!is<Id<Slot>>(value) || ledger.storage.bare(value)) {
            continue;
        }
        if (body !== null) {
            const node = handover.demands.node(ownerOf(body), position, partKept);
            given(handover, ledger, held, value, node);
            continue;
        }
        // The type does not say that the function keeps a value. A function that keeps something behind a loan never gets
        // such a type.
        const slot: Slot = ledger.body.rows.slots.at(value);
        if (!slot.content.owned() || covered(ledger.evidence, target, callee, position, slot.type)) {
            continue;
        }
        given(handover, ledger, held, value, null);
    }
}

// What somebody knows about a function that they call as a value or through an interface.
export class Seen implements ImplicitlyCopyable {
    readonly signature: TypeId;
    // The type of the value, and the function of the interface.
    readonly callee: TypeId;
    readonly slot: SlotTarget | null;

    constructor(signature: TypeId, callee: TypeId, slot: SlotTarget | null) {
        this.signature = signature;
        this.callee = callee;
        this.slot = slot;
    }
}

// A caller of the value cannot know that the function keeps something. A receiver is the first input of the body.
export function convert(
    demands: mut<Demands>,
    evidence: Evidence,
    body: BodyId | ExternalId,
    seen: Seen,
    site: Span,
): void {
    const first: uint32 = seen.slot === null ? 0 : 1;
    for (let position: uint32 = 0; position < evidence.inputCount(seen.signature); position += 1) {
        const input = evidence.input(seen.signature, position);
        if (evidence.loanCount(input.type) === 0 || evidence.openLoans(input.type)) {
            continue;
        }
        if (input.access.owned() && !covered(evidence, seen.slot, seen.callee, first + position, input.type)) {
            continue;
        }
        const related = evidence.parameter(body, position);
        if (related === null) {
            continue;
        }
        const misuse = Misuse.plain(issueORIGIN02, site, related);
        if (!is<Id<ExternalKey>>(body)) {
            const node = demands.node(ownerOf(body), first + position, partKept);
            demands.refuse(node, misuse, null);
        } else if (evidence.keeps(body, first + position)) {
            demands.refuse(null, misuse, null);
        }
    }
}

// The class shows itself through an interface. Whoever calls the function there gives only a loan of the object.
export function received(demands: mut<Demands>, evidence: Evidence, body: InstanceId, site: Span): void {
    const node = demands.node(ownerOf(body), 0, partKept);
    demands.refuse(node, Misuse.plain(issueORIGIN02, site, evidence.named(body)), null);
}

// The closure gets its captures when it is made.
export function enclosed(
    handover: mut<Handover>,
    ledger: mut<Ledger>,
    held: Lending,
    row: ClosureBuild,
    operation: OperationId,
): void {
    if (!handover.active) {
        return;
    }
    for (let position: uint32 = 0; position < row.captures.count; position += 1) {
        const value = ledger.body.rows.captures.at(ledger.body.rows.pool.at(row.captures, position)).value;
        const node = handover.demands.node(ownerOf(row.body), captureNumber(position), partKept);
        given(handover, ledger, held, value, node);
    }
    if (!handover.first(operation)) {
        return;
    }
    const type = ledger.body.rows.slots.at(row.result).type;
    convert(handover.demands, ledger.evidence, row.body, new Seen(type, type, null), spanOf(ledger, operation));
}
