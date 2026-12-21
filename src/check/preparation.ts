import type { ScalarFacts } from "../evaluate/constants.js";
import type { Instance } from "./instances.js";
import type { MethodCall, SourceCall } from "./operations.js";
import type { DeclarationId, NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";

export class Demand {
    readonly kind: "Demand" = "Demand";
    readonly declaration: DeclarationId;
    readonly source: NodeId;

    constructor(declaration: DeclarationId, source: NodeId) {
        this.declaration = declaration;
        this.source = source;
    }
}

export class Expansion {
    readonly kind: "Expansion" = "Expansion";
    readonly instance: Instance;
    readonly source: NodeId;
    readonly requests = new List<NodeId>();
    readonly counts = new List<NodeId>();
    facts: ScalarFacts | null = null;
    next: uint32 = 0;
    countIndex: uint32 = 0;
    valid = true;

    constructor(instance: Instance, source: NodeId) {
        this.instance = instance;
        this.source = source;
    }
}

export class Application {
    readonly action: MethodCall | SourceCall;
    readonly site: NodeId;
    readonly instance: Instance | null;

    constructor(action: MethodCall | SourceCall, site: NodeId, instance: Instance | null) {
        this.action = action;
        this.site = site;
        this.instance = instance;
    }
}

export class Preparation {
    private readonly stack = new List<Demand | Expansion>();
    private readonly states = new PairIndex();
    private waiting: Demand | null = null;
    private application: Application | null = null;

    settled(declaration: DeclarationId): boolean {
        return this.states.lookup(declaration.index(), 1) !== null;
    }

    follow(this: mut<Preparation>, declaration: DeclarationId): void {
        const root = this.current();
        if (root?.kind === "Demand") this.states.insert(declaration.index(), 2, root.declaration.index());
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

    pending(): boolean { return this.waiting !== null || this.application !== null; }

    requireApplication(this: mut<Preparation>, application: Application): void {
        if (this.pending()) throw new Error("Unprocessed application demand");
        this.application = application;
    }

    takeApplication(this: mut<Preparation>): Application | null {
        const task = this.application;
        this.application = null;
        return task;
    }

    expand(this: mut<Preparation>, expansion: Expansion): void { this.stack.append(expansion); }

    current(): Demand | Expansion | null {
        return this.stack.count() === 0 ? null : this.stack.at(this.stack.count() - 1);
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
        if (this.application !== null) return;
        if (this.waiting === null) {
            const finished = this.stack.pop();
            if (finished.kind === "Demand") this.states.insert(finished.declaration.index(), 1, 0);
            else finished.instance.finish(finished.valid);
        } else {
            this.begin(this.waiting);
            this.waiting = null;
        }
    }
}
