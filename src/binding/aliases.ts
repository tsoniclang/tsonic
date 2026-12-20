import { type DeclarationId, NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import type { Bindings } from "./scopes.js";

class Expansion {
    readonly id: DeclarationId;
    readonly end: uint32;
    position: uint32;

    constructor(id: DeclarationId, bindings: Bindings, syntax: Syntax) {
        this.id = id;
        this.position = syntax.aliasTarget(bindings.definition(id)).index();
        this.end = bindings.extent(id);
    }

    next(this: mut<Expansion>, syntax: Syntax): NodeId | null {
        while (this.position < this.end) {
            const site = new NodeId(this.position);
            this.position += 1;
            if (syntax.kind(site) === "TypeName" || syntax.kind(site) === "TypeHead") return site;
        }
        return null;
    }
}

const unseen = 0;
const active = 1;
const finished = 2;

export function aliasOrder(syntax: Syntax, bindings: Bindings, reports: mut<Reports>): Uint32Vector | null {
    if (reports.stopped()) return null;
    const order = new Uint32Vector(bindings.count());
    const state = new Uint32Vector(bindings.count());
    const path = new List<Expansion>();
    for (let index: uint32 = 0; index < bindings.count(); index += 1) state.append(unseen);
    for (let index: uint32 = 0; index < bindings.count(); index += 1) {
        if (state.at(index) !== unseen) continue;
        const id = bindings.declarationAt(index);
        if (syntax.kind(bindings.definition(id)) !== "TypeAlias") continue;
        state.replace(index, active);
        path.append(new Expansion(id, bindings, syntax));
        while (path.count() !== 0) {
            const frame = path.pop();
            const site = frame.next(syntax);
            if (site === null) {
                order.append(frame.id.index());
                state.replace(frame.id.index(), finished);
                continue;
            }
            if (!reports.admitWork("dependency", 1, syntax.span(site))) return null;
            path.append(frame);
            const binding = bindings.typeBinding(site);
            if (binding === null || binding.kind !== "Source" || binding.position !== null) continue;
            const target = binding.owner;
            if (syntax.kind(bindings.definition(target)) !== "TypeAlias") continue;
            const status = state.at(target.index());
            if (status === active) {
                const first = syntax.span(bindings.nameNode(target));
                if (!reports.report(Finding.cyclicAlias(syntax.span(site), first))) return null;
            } else if (status === unseen) {
                state.replace(target.index(), active);
                path.append(new Expansion(target, bindings, syntax));
            }
        }
    }
    return order;
}
