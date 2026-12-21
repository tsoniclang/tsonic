import type { NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../platform/stack.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import type { Incoming, Initialization } from "./initialization.js";

export function cleanupConflict(syntax: Syntax, site: NodeId, invalid: NodeId, failure: mut<BodyBuilder> | null,
    reports: mut<Reports>): boolean {
    if (failure !== null) return failure.failures.protect(syntax, site, syntax.span(invalid), "Loan", reports);
    reports.report(Finding.access("LOAN02", syntax.span(site), syntax.span(invalid)));
    return false;
}

class Cleanup {
    readonly source: NodeId;
    readonly need: "Value" | "Cleanup";

    constructor(source: NodeId, need: "Value" | "Cleanup") {
        this.source = source;
        this.need = need;
    }
}

// Selection knows which owners are present. Ordered access knows which
// of their loans have expired at this exact operation. Both contribute
// to the same transfer before its handler can resume it.
export class OperandExit {
    readonly kind: "OperandExit";
    readonly node: NodeId;
    private readonly boundary: NodeId;
    readonly close: boolean;
    private cleanup: List<Cleanup> | null;
    state: Incoming | null;

    constructor(node: NodeId, boundary: NodeId, close: boolean) {
        this.kind = "OperandExit";
        this.cleanup = null;
        this.state = null;
        this.node = node;
        this.boundary = boundary;
        this.close = close;
    }

    retain(this: mut<OperandExit>, source: NodeId, need: "Value" | "Cleanup"): void {
        if (this.cleanup === null) this.cleanup = createList<Cleanup>();
        appendRow(this.cleanup, new Cleanup(source, need));
    }

    complete(syntax: Syntax, builder: mut<BodyBuilder>, writes: Initialization, mark: uint32, reports: mut<Reports>): boolean {
        const site = syntax.span(this.node);
        if (this.state !== null && !writes.collectSupports(mark, this.boundary, this.state, site, reports)) return false;
        if (this.cleanup === null) return true;
        const loans = writes.loans;
        if (loans === null) throw new Error("Missing operand loans");
        if (!reports.admitWork("flow", rowCount(this.cleanup), site)) return false;
        for (let index: uint32 = 0; index < rowCount(this.cleanup); index += 1) {
            const slot = rowAt(this.cleanup, index);
            const invalid = loans.invalid(writes, slot.source, null, site, reports, slot.need);
            if (reports.stopped()) return false;
            if (invalid === null) continue;
            return cleanupConflict(syntax, this.node, invalid, this.close ? null : builder, reports);
        }
        return true;
    }
}

export class OperandExits {
    private readonly positions: PairIndex;
    private entries: List<OperandExit>;
    private cuts: boolean;

    constructor() {
        this.positions = new PairIndex();
        this.entries = createList<OperandExit>();
        this.cuts = false;
    }

    suspends(): boolean { return this.cuts; }

    record(this: mut<OperandExits>, node: NodeId, boundary: NodeId, close: boolean): mut<OperandExit> {
        if (this.positions.insert(node.index(), close ? 1 : 0, rowCount(this.entries)) !== null) {
            throw new Error("Duplicate operand exit");
        }
        if (close) this.cuts = true;
        appendRow(this.entries, new OperandExit(node, boundary, close));
        return editLast(this.entries);
    }

    at(node: NodeId, close: boolean): OperandExit | null {
        const slot = this.positions.lookup(node.index(), close ? 1 : 0);
        return slot === null ? null : rowAt(this.entries, slot);
    }
}
