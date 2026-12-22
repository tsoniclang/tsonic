import { chargeHeaders } from "../model/charges.js";
import { issueEXTERNAL01, issueEXTERNAL02 } from "../model/codes.js";
import { kindCallable, kindInt16, kindInt32, kindInt64, kindInt8 } from "../model/type-kinds.js";
import { type ExternalRules, ExternalSlot } from "../model/external.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";

export class ExternalBindings {
    private slots: PairIndex | null;
    private file: uint32;
    private next: uint32;

    constructor() {
        this.slots = null;
        this.file = 0;
        this.next = 0;
    }

    advance(this: mut<ExternalBindings>, syntax: Syntax, end: uint32, reports: mut<Reports>): boolean {
        while (this.file < end) {
            const file = syntax.file(this.file);
            if (this.next !== file.parsed.unit().externalCount()
                && !reports.report(Finding.external(issueEXTERNAL01, syntax.span(file.root()), null))) return false;
            this.file += 1;
            this.next = 0;
        }
        return true;
    }

    bind(this: mut<ExternalBindings>, syntax: Syntax, node: NodeId, reports: mut<Reports>): boolean {
        const file = syntax.fileOf(node);
        if (!this.advance(syntax, file.position, reports)) return false;
        const source = file.parsed.unit();
        const slot = this.next;
        if (slot >= source.externalCount()) return reports.report(Finding.external(issueEXTERNAL01, syntax.span(node), null));
        this.next += 1;
        if (source.external(slot).start() !== syntax.span(node).start()) {
            return reports.report(Finding.external(issueEXTERNAL01, syntax.span(node), null));
        }
        if (this.slots === null) this.slots = new PairIndex();
        this.slots.insert(node.index(), 0, slot);
        return true;
    }

    lookup(node: NodeId): ExternalSlot | null {
        const position = this.slots === null ? null : this.slots.lookup(node.index(), 0);
        return position === null ? null : new ExternalSlot(node, position);
    }

    selected(syntax: Syntax, id: DeclarationId): ExternalSlot {
        const slot = this.lookup(syntax.definition(id.index()));
        if (slot === null) throw new Error("Missing selected external contract");
        return slot;
    }
}

export function checkExternal(syntax: Syntax, node: NodeId, types: Types, signature: TypeId,
    contract: ExternalRules, reports: mut<Reports>): boolean {
    const count = types.parameterCount(signature);
    const site = syntax.span(node);
    if (count !== contract.parameterCount()) return reports.report(Finding.external(issueEXTERNAL02, site, null));
    if (!reports.admitWork(chargeHeaders.work, count, site)) return false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const parameter = contract.parameter(slot);
        const access = types.parameterAccess(signature, slot);
        const kind = types.kind(types.parameterType(signature, slot));
        const writes = parameter.normalWrite() !== "None" || parameter.failureWrite() !== "None";
        if ((writes && !access.mutable())
            || (contract.failure() === "Never" && parameter.failureWrite() !== "None")
            || (parameter.retained() && !access.owned())
            || (parameter.callback() !== "Never" && !kind.same(kindCallable))
            || (parameter.callback() === "Retained" && !parameter.retained())
            || (parameter.condition() === "ExcludeSignedMinimum" && !kind.same(kindInt8) && !kind.same(kindInt16)
                && !kind.same(kindInt32) && !kind.same(kindInt64))) {
            if (!reports.report(Finding.external(issueEXTERNAL02, syntax.span(syntax.parameter(node, slot)), site))) return false;
        }
    }
    return true;
}
