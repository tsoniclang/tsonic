import { chargeFlow } from "../diagnostics/dimensions.js";
import { issueLOAN02 } from "../diagnostics/codes.js";
import { exitClose, exitThrow } from "./control.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { move, Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, exchangeRow, rowAt, rowCount, type List } from "../platform/list.js";
import { type FailureChecks, loanRisk } from "./failures.js";
import { PairIndex } from "../base/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import type { Handlers } from "./handlers.js";
import type { Initialization } from "./initialization.js";

export function cleanupConflict(syntax: Syntax, site: NodeId, invalid: NodeId, failures: mut<FailureChecks>,
    failing: boolean, reports: mut<Reports>): boolean {
    if (failing) return failures.protect(syntax, site, syntax.span(invalid), loanRisk, reports);
    reports.report(Finding.plain(issueLOAN02, syntax.span(site), syntax.span(invalid)));
    return false;
}

class Cleanup implements ImplicitlyCopyable {
    readonly source: NodeId;
    readonly cleanupOnly: boolean;

    constructor(source: NodeId, cleanupOnly: boolean) {
        this.source = source;
        this.cleanupOnly = cleanupOnly;
    }
}

// Selection knows which owners are present. Ordered access knows which
// of their loans have expired at this exact operation. Both contribute
// to the same transfer before its handler can resume it.
export class OperandExit {
    readonly node: NodeId;
    private readonly boundary: NodeId;
    readonly close: boolean;
    private cleanup: List<Cleanup> | null;
    private handler: uint32 | null;
    private transfer: uint32;

    constructor(node: NodeId, boundary: NodeId, close: boolean) {
        this.cleanup = null;
        this.handler = null;
        this.transfer = 0;
        this.node = node;
        this.boundary = boundary;
        this.close = close;
    }

    route(this: mut<OperandExit>, handler: uint32, transfer: uint32): void {
        if (this.handler !== null) throw new Error("Duplicate operand route");
        this.handler = handler;
        this.transfer = transfer;
    }

    retain(this: mut<OperandExit>, source: NodeId, cleanupOnly: boolean): void {
        if (this.cleanup === null) this.cleanup = createList<Cleanup>();
        appendRow(this.cleanup, new Cleanup(source, cleanupOnly));
    }

    complete(syntax: Syntax, builder: mut<BodyBuilder>, writes: Initialization, handlers: mut<Handlers>,
        mark: uint32, reports: mut<Reports>): boolean {
        const site = syntax.span(this.node);
        if (this.handler !== null) {
            let handler = handlers.edit(this.handler);
            if (handler.site.position !== this.boundary.position) throw new Error("Mismatched operand handler");
            let transfer = editRow(handler.transfers, this.transfer);
            if (transfer.exit.source.position !== this.node.position || !transfer.exit.kind.same(this.close ? exitClose : exitThrow)) {
                throw new Error("Mismatched operand transfer");
            }
            if (!writes.journal.collectSupports(mark, this.boundary, transfer.state, site, reports)) return false;
        }
        if (this.cleanup === null) return true;
        if (writes.loans === null) throw new Error("Missing operand loans");
        if (!reports.admitWork(chargeFlow, rowCount(this.cleanup), site)) return false;
        for (let index: uint32 = 0; index < rowCount(this.cleanup); index += 1) {
            const slot = rowAt(this.cleanup, index);
            const invalid = writes.loans.invalidOnExit(writes, slot.source, site, reports, slot.cleanupOnly);
            if (reports.stopped()) return false;
            if (invalid === null) continue;
            return cleanupConflict(syntax, this.node, invalid, builder.failures, !this.close, reports);
        }
        return true;
    }
}

export class OperandExits {
    private positions: PairIndex;
    private entries: List<OperandExit | null>;
    private cuts: boolean;

    constructor() {
        this.positions = new PairIndex();
        this.entries = createList<OperandExit | null>();
        this.cuts = false;
    }

    suspends(): boolean { return this.cuts; }

    record(this: mut<OperandExits>, node: NodeId, boundary: NodeId, close: boolean): uint32 {
        const position = rowCount(this.entries);
        if (this.positions.insert(node.position, close ? 1 : 0, position) !== null) {
            throw new Error("Duplicate operand exit");
        }
        if (close) this.cuts = true;
        appendRow<OperandExit | null>(this.entries, new OperandExit(node, boundary, close));
        return position;
    }

    edit(this: mut<OperandExits>, position: uint32, node: NodeId, close: boolean): mut<OperandExit> {
        let entry = editRow(this.entries, position);
        if (entry === null || entry.node.position !== node.position || entry.close !== close) {
            throw new Error("Crossed operand exit");
        }
        return entry;
    }

    take(this: mut<OperandExits>, node: NodeId, close: boolean): OperandExit | null {
        const slot = this.positions.lookup(node.position, close ? 1 : 0);
        if (slot === null) return null;
        const exit = exchangeRow<OperandExit | null>(this.entries, slot, null);
        if (exit === null) throw new Error("Operand exit already taken");
        return move(exit);
    }
}
