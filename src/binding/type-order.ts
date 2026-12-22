import { legacyAliasTarget, legacyKind, legacyTypeParameters, formTypeAlias, formTypeHead, formTypeName } from "../syntax/legacy.js";
import { issueBIND03 } from "../diagnostics/codes.js";
import { Id } from "../base/id.js";
import { chargeDependency } from "../diagnostics/dimensions.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowCount } from "../platform/list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import type { Bindings } from "./scopes.js";

class Expansion {
    readonly id: DeclarationId;
    private readonly definition: NodeId;
    private readonly parameters: NodeId | null;
    private parameter: uint32;
    private position: uint32;
    private end: uint32;
    private alias: boolean;

    constructor(id: DeclarationId, bindings: Bindings, syntax: Syntax) {
        this.parameter = 0;
        this.position = 0;
        this.end = 0;
        this.id = id;
        this.definition = bindings.definition(id);
        this.parameters = legacyTypeParameters(syntax, this.definition);
        this.alias = legacyKind(syntax, this.definition).same(formTypeAlias);
    }

    next(this: mut<Expansion>, syntax: Syntax, bindings: Bindings): NodeId | null {
        while (true) {
            while (this.position < this.end) {
                const site = new Id<Node>(this.position);
                this.position += 1;
                if (legacyKind(syntax, site).same(formTypeName) || legacyKind(syntax, site).same(formTypeHead)) return site;
            }
            if (this.parameters !== null && this.parameter < syntax.childCount(this.parameters)) {
                const bound = bindings.staticBound(syntax.child(this.parameters, this.parameter));
                this.parameter += 1;
                if (bound === null || syntax.childCount(bound) !== 2) continue;
                this.position = syntax.child(bound, 1).position;
                this.end = syntax.subtreeEnd(bound);
            } else if (this.alias) {
                this.alias = false;
                this.position = legacyAliasTarget(syntax, this.definition).position;
                this.end = bindings.extent(this.id);
            } else return null;
        }
    }
}

const unseen: uint32 = 0;
const active: uint32 = 1;
const finished: uint32 = 2;

function needed(syntax: Syntax, definition: NodeId): boolean {
    return legacyKind(syntax, definition).same(formTypeAlias) || legacyTypeParameters(syntax, definition) !== null;
}

export function typeOrder(syntax: Syntax, bindings: Bindings, reports: mut<Reports>): Uint32Vector | null {
    if (reports.stopped()) return null;
    let order = new Uint32Vector(bindings.count());
    let state = new Uint32Vector(bindings.count());
    let path = createList<Expansion>();
    for (let index: uint32 = 0; index < bindings.count(); index += 1) state.append(unseen);
    for (let index: uint32 = 0; index < bindings.count(); index += 1) {
        if (state.at(index) !== unseen) continue;
        const id = bindings.declarationAt(index);
        if (!needed(syntax, bindings.definition(id))) continue;
        state.replace(index, active);
        appendRow(path, new Expansion(id, bindings, syntax));
        while (rowCount(path) !== 0) {
            let frame = popRow(path);
            const site = frame.next(syntax, bindings);
            if (site === null) {
                order.append(frame.id.position);
                state.replace(frame.id.position, finished);
                continue;
            }
            if (!reports.admitWork(chargeDependency, 1, syntax.span(site))) return null;
            appendRow(path, move(frame));
            if (bindings.staticInput(site) !== null) continue;
            const binding = bindings.sourceType(site);
            if (binding === null || binding.position !== null) continue;
            const target = binding.owner;
            if (!needed(syntax, bindings.definition(target))) continue;
            const status = state.at(target.position);
            if (status === active) {
                const first = syntax.span(bindings.nameNode(target));
                if (!reports.report(Finding.plain(issueBIND03, syntax.span(site), first))) return null;
            } else if (status === unseen) {
                state.replace(target.position, active);
                appendRow(path, new Expansion(target, bindings, syntax));
            }
        }
    }
    return move(order);
}
