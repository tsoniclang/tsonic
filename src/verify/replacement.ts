import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { ClosureId, InstanceId } from "../core/key.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../platform/list.js";
import type { Misuse } from "./journal.js";

const closures: uint32 = 0x8000_0000;

// The body of an instance or of a closure.
export class Owner implements ImplicitlyCopyable {
    readonly number: uint32;

    constructor(number: uint32) { this.number = number; }
}

export function instanceOwner(id: InstanceId): Owner { return new Owner(id.position); }
export function closureOwner(id: ClosureId): Owner { return new Owner(closures + id.position); }

// The inputs of a body and its captures.
export function captureNumber(position: uint32): uint32 { return closures + position; }

// What a caller has lent for change with one input.
export class Share implements ImplicitlyCopyable {
    constructor() {}
}

export type ShareId = Id<Share>;

// What the loan refers to, anything behind that, and what the loan at a loan position refers to.
export const shareLoan: uint32 = 0;
export const shareBehind: uint32 = 1;
export const shareFirst: uint32 = 2;

// Who else replaces a share if a function replaces its own.
class Callers {
    shares: IdList<Share>;
    receivers: List<Misuse>;

    constructor() {
        this.shares = new IdList<Share>();
        this.receivers = createList<Misuse>();
    }
}

// Which functions replace the whole of what they get. Bodies add to it in any order.
export class Replacements {
    private inputs: PairIndex;
    private shares: PairIndex;
    private callers: List<Callers>;
    private known: PairIndex;
    // One if the share is replaced.
    private replaced: Uint32Vector;
    private pending: IdList<Share>;
    // Receivers that a hook or a finish method replaces by itself.
    private direct: List<Misuse>;

    constructor() {
        this.inputs = new PairIndex();
        this.shares = new PairIndex();
        this.callers = createList<Callers>();
        this.known = new PairIndex();
        this.replaced = new Uint32Vector(0xffff_ffff);
        this.pending = new IdList<Share>();
        this.direct = createList<Misuse>();
    }

    share(this: mut<Replacements>, owner: Owner, input: uint32, part: uint32): ShareId {
        const count = this.inputs.count();
        const row = this.inputs.insert(owner.number, input, count) ?? count;
        const next = this.shares.count();
        const known = this.shares.insert(row, part, next);
        if (known !== null) return new Id<Share>(known);
        appendRow(this.callers, new Callers());
        this.replaced.append(0);
        return new Id<Share>(next);
    }

    // A function replaces the share.
    replace(this: mut<Replacements>, share: ShareId): void {
        if (this.replaced.at(share.position) !== 0) return;
        this.replaced.replace(share.position, 1);
        this.pending.append(share);
    }

    // If a function replaces the first share, its caller replaces the second one.
    pass(this: mut<Replacements>, callee: ShareId, caller: ShareId): void {
        if (this.known.insert(callee.position, caller.position, 0) !== null) return;
        let callers: mut<Callers> = editRow(this.callers, callee.position);
        callers.shares.append(caller);
    }

    // The same if the caller has to keep it. Null if the finding does not depend on a function.
    refuse(this: mut<Replacements>, callee: ShareId | null, finding: Misuse): void {
        if (callee === null) {
            appendRow(this.direct, finding);
            return;
        }
        let callers: mut<Callers> = editRow(this.callers, callee.position);
        appendRow(callers.receivers, finding);
    }

    // After the last body. False if there is a finding or if the work is refused.
    solve(this: mut<Replacements>, reports: mut<Reports>): boolean {
        if (!report(this.direct, reports)) return false;
        while (this.pending.count() !== 0) {
            const share = this.pending.pop();
            const count = rowAt(this.callers, share.position).shares.count();
            if (!report(rowAt(this.callers, share.position).receivers, reports)) return false;
            for (let position: uint32 = 0; position < count; position += 1) {
                const caller = rowAt(this.callers, share.position).shares.at(position);
                this.replace(caller);
            }
        }
        return !reports.hasErrors();
    }
}

function report(findings: List<Misuse>, reports: mut<Reports>): boolean {
    for (let position: uint32 = 0; position < rowCount(findings); position += 1) {
        const row = rowAt(findings, position);
        if (!reports.report(Finding.plain(row.code, row.site, row.related))) return false;
    }
    return true;
}
