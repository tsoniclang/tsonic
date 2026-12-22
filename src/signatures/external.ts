import { is, type owned, Error, type mut, type uint32 } from "../platform/core.js";
import { Routine } from "../syntax/declaration.js";
import { chargeHeaders } from "../diagnostics/dimensions.js";
import { issueEXTERNAL01, issueEXTERNAL02 } from "../diagnostics/codes.js";
import { kindCallable, kindInt16, kindInt32, kindInt64, kindInt8 } from "../types/domains.js";
import { ExternalSlot } from "../syntax/external-slot.js";
import { type DeclarationId } from "../names/declaration.js";
import { type TypeId } from "../types/type-rows.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { PairIndex } from "../base/pair-index.js";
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
                && !reports.report(Finding.plain(issueEXTERNAL01, syntax.span(file.root()), null))) return false;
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
        if (slot >= source.externalCount()) return reports.report(Finding.plain(issueEXTERNAL01, syntax.span(node), null));
        this.next += 1;
        if (source.external(slot).start !== syntax.span(node).start()) {
            return reports.report(Finding.plain(issueEXTERNAL01, syntax.span(node), null));
        }
        if (this.slots === null) this.slots = new PairIndex();
        this.slots.insert(node.position, 0, slot);
        return true;
    }

    lookup(node: NodeId): ExternalSlot | null {
        const position = this.slots === null ? null : this.slots.lookup(node.position, 0);
        return position === null ? null : new ExternalSlot(node, position);
    }

    selected(syntax: Syntax, id: DeclarationId): ExternalSlot {
        const slot = this.lookup(syntax.definition(id.position));
        if (slot === null) throw new Error("Missing selected external contract");
        return slot;
    }
    check(syntax: Syntax, node: NodeId, types: Types, signature: TypeId, reports: mut<Reports>): boolean {
        const position = this.lookup(node);
        if (position === null) return !reports.stopped();
        const contract = syntax.external(position);
        const declaration = syntax.production(node);
        if (!is<Routine>(declaration)) throw new Error("Expected external routine");
        const count = types.parameterCount(signature);
        const site = syntax.span(node);
        if (count !== contract.parameterCount()) return reports.report(Finding.plain(issueEXTERNAL02, site, null));
        if (!reports.admitWork(chargeHeaders, count, site)) return false;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const parameter = contract.parameter(slot);
            const access = types.parameterAccess(signature, slot);
            const kind = types.kind(types.parameterType(signature, slot));
            const writes = parameter.normal.changes() || parameter.failure.changes();
            if ((writes && !access.mutable())
                || (!contract.effects.mayFail && parameter.failure.changes())
                || (parameter.retained && !access.owned())
                || (parameter.callback.invokes() && !kind.same(kindCallable))
                || (parameter.callback.retains() && !parameter.retained)
                || (parameter.excludesMinimum() && !kind.same(kindInt8) && !kind.same(kindInt16)
                    && !kind.same(kindInt32) && !kind.same(kindInt64))) {
                if (!reports.report(Finding.plain(issueEXTERNAL02, syntax.span(syntax.child(node, declaration.parameters.inputs.first + slot)), site))) return false;
            }
        }
        return true;
    }
}
