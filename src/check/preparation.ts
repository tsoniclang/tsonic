import type { DeclarationId, NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";

export class Demand {
    readonly declaration: DeclarationId;
    readonly source: NodeId;

    constructor(declaration: DeclarationId, source: NodeId) {
        this.declaration = declaration;
        this.source = source;
    }
}

export class Preparation {
    private readonly stack = new List<Demand>();
    private readonly states = new PairIndex();
    private waiting: Demand | null = null;

    settled(declaration: DeclarationId): boolean {
        return this.states.lookup(declaration.index(), 1) !== null;
    }

    follow(this: mut<Preparation>, declaration: DeclarationId): void {
        const root = this.current();
        if (root !== null) this.states.insert(declaration.index(), 2, root.index());
    }

    answered(this: mut<Preparation>, declaration: DeclarationId): void {
        this.states.insert(declaration.index(), 3, 0);
    }

    private origin(target: DeclarationId): uint32 | null {
        const id = target.index();
        const root = this.states.lookup(id, 3) === null ? this.states.lookup(id, 2) ?? id : id;
        return this.states.lookup(root, 1) === null ? this.states.lookup(root, 0) : null;
    }

    active(target: DeclarationId): boolean { return this.origin(target) !== null; }

    pending(): boolean { return this.waiting !== null; }

    current(): DeclarationId | null {
        return this.stack.count() === 0 ? null : this.stack.at(this.stack.count() - 1).declaration;
    }

    begin(this: mut<Preparation>, request: Demand): void {
        if (this.states.insert(request.declaration.index(), 0, this.stack.count()) !== null) {
            throw new Error("Duplicate declaration request");
        }
        this.stack.append(request);
    }

    need(this: mut<Preparation>, syntax: Syntax, target: DeclarationId, site: NodeId, reports: mut<Reports>): void {
        if (this.waiting !== null || this.settled(target)) return;
        const first = this.origin(target);
        if (first === null) {
            this.waiting = new Demand(target, site);
            return;
        }
        const root = syntax.span(this.stack.at(first).source);
        if (!reports.admitWork("constant", this.stack.count() - first, root)) return;
        const trail = new List<Span>();
        let edge = syntax.span(site);
        if (first + 1 < this.stack.count()) {
            edge = syntax.span(this.stack.at(first + 1).source);
            for (let index: uint32 = first + 2; index < this.stack.count(); index += 1) {
                trail.append(syntax.span(this.stack.at(index).source));
            }
            trail.append(syntax.span(site));
        }
        reports.report(Finding.constant("CONST02", root, edge, trail));
    }

    advance(this: mut<Preparation>): void {
        if (this.waiting === null) {
            const finished = this.stack.pop();
            this.states.insert(finished.declaration.index(), 1, 0);
        } else {
            this.begin(this.waiting);
            this.waiting = null;
        }
    }
}
