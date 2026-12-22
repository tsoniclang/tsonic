import { legacyUngroup } from "../syntax/legacy.js";
import { chargeAccess } from "../diagnostics/dimensions.js";
import { issueLOCK01, issueLOCK02 } from "../diagnostics/codes.js";
import { actResourceCall } from "./action-kinds.js";
import { resourceLock } from "./storage-actions.js";
import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { move, Error, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import { readAccess } from "./operands.js";
import { Loans } from "./loans.js";
import { dependencies, Requirements } from "./loan-sources.js";
import type { Place } from "./places.js";

class Held {
    readonly binding: NodeId;
    readonly definite: Place | null;

    constructor(binding: NodeId, definite: Place | null) {
        this.binding = binding;
        this.definite = definite;
    }
}

export class Guards {
    private active: List<Held>;

    constructor() {
        this.active = createList<Held>();
    }

    last(): NodeId | null {
        const count = rowCount(this.active);
        return count === 0 ? null : rowAt(this.active, count - 1).binding;
    }

    acquire(this: mut<Guards>, syntax: Syntax, binding: NodeId, target: Place | null, reports: mut<Reports>): boolean {
        if (target !== null && target.uncertain === null) {
            const site = syntax.span(binding);
            if (!reports.admitWork(chargeAccess, rowCount(this.active), site)) return false;
            for (let index: uint32 = 0; index < rowCount(this.active); index += 1) {
                const held = rowAt(this.active, index);
                if (held.definite !== null && held.definite.id.index() === target.id.index()) {
                    reports.report(Finding.plain(issueLOCK02, site, syntax.span(held.binding)));
                    return false;
                }
            }
        }
        appendRow(this.active, new Held(binding, target));
        return true;
    }

    release(this: mut<Guards>, binding: NodeId): void {
        if (popRow(this.active).binding.position !== binding.position) throw new Error("Guard release out of order");
    }
}

export function acquireGuard(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    owner: DeclarationId, writes: mut<Initialization>, node: NodeId, reports: mut<Reports>): boolean {
    const call = legacyUngroup(syntax, syntax.child(node, 1));
    const action = builder.action(call);
    if (action === null || !action.kind.same(actResourceCall) || !builder.output.ops.resourceCall.get(action).target.operation.same(resourceLock)) {
        if (action !== null) reports.report(Finding.plain(issueLOCK01, syntax.span(call), syntax.span(node)));
        return false;
    }
    if (!writes.live()) return true;
    const receiver = legacyUngroup(syntax, builder.output.ops.resourceCall.get(action).target.base);
    const type = builder.actionType(receiver);
    if (type === null) throw new Error("Missing lock receiver");
    const sources = dependencies(syntax, bindings, owner, headers, builder, writes, receiver, type, reports, Requirements.lock());
    if (sources === null) return false;
    writes.ensureLoans();
    for (let index: uint32 = 0; index < rowCount(sources); index += 1) {
        if (!Loans.touch(syntax, writes, rowAt(sources, index).place, readAccess, syntax.span(receiver), reports, null)) return false;
    }
    const base = builder.action(receiver);
    if (base === null) throw new Error("Missing lock receiver");
    const place = writes.locate(builder.output.ops, syntax, bindings.definition(owner), base);
    if (!writes.guards().acquire(syntax, node, place, reports)) return false;
    Loans.bind(writes, node, false, move(sources), node);
    return true;
}
