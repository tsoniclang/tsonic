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

export class Initializer {
    readonly kind: "Initializer" = "Initializer";
    readonly declaration: DeclarationId;
    readonly source: NodeId;
    next: uint32;

    constructor(syntax: Syntax, declaration: DeclarationId, source: NodeId) {
        this.declaration = declaration;
        this.source = source;
        this.next = syntax.constantValue(syntax.definition(declaration.index())).index();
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

const entered = 0;
const settled = 1;
const followedBy = 2;
const answered = 3;
const typing = 4;
const typed = 5;

export class Preparation {
    private readonly stack = new List<Demand | Initializer | Expansion>();
    private readonly states = new PairIndex();
    private waiting: Demand | Initializer | null = null;
    private application: Application | null = null;

    settled(declaration: DeclarationId): boolean {
        return this.states.lookup(declaration.index(), settled) !== null;
    }

    follow(this: mut<Preparation>, declaration: DeclarationId): void {
        const root = this.current();
        if (root?.kind === "Demand") this.states.insert(declaration.index(), followedBy, root.declaration.index());
    }

    answered(this: mut<Preparation>, declaration: DeclarationId): void {
        this.states.insert(declaration.index(), answered, 0);
    }

    private origin(target: DeclarationId): uint32 | null {
        const id = target.index();
        const root = this.states.lookup(id, answered) === null ? this.states.lookup(id, followedBy) ?? id : id;
        return this.states.lookup(root, settled) === null ? this.states.lookup(root, entered) : null;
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

    current(): Demand | Initializer | Expansion | null {
        return this.stack.count() === 0 ? null : this.stack.at(this.stack.count() - 1);
    }

    begin(this: mut<Preparation>, request: Demand | Initializer): void {
        if (this.states.insert(request.declaration.index(), request.kind === "Demand" ? entered : typing, this.stack.count()) !== null) {
            throw new Error("Duplicate declaration request");
        }
        this.stack.append(request);
    }

    typed(declaration: DeclarationId): boolean {
        return this.states.lookup(declaration.index(), typed) !== null;
    }

    needType(this: mut<Preparation>, syntax: Syntax, target: DeclarationId, site: NodeId, reports: mut<Reports>): void {
        if (this.pending() || this.typed(target)) return;
        const first = this.states.lookup(target.index(), typing);
        if (first === null) this.waiting = new Initializer(syntax, target, site);
        else this.cycle(syntax, first, site, true, reports);
    }

    need(this: mut<Preparation>, syntax: Syntax, target: DeclarationId, site: NodeId, reports: mut<Reports>): void {
        if (this.waiting !== null || this.settled(target)) return;
        const first = this.origin(target) ?? (this.typed(target) ? null : this.states.lookup(target.index(), typing));
        if (first === null) {
            this.waiting = new Demand(target, site);
            return;
        }
        this.cycle(syntax, first, site, false, reports);
    }

    private cycle(syntax: Syntax, first: uint32, site: NodeId, typeEdge: boolean, reports: mut<Reports>): void {
        const head = this.stack.at(first);
        let typeCycle = typeEdge && head.kind === "Initializer";
        const root = syntax.span(head.kind === "Initializer"
            ? syntax.definitionName(syntax.definition(head.declaration.index())) : head.source);
        if (!reports.admitWork("constant", this.stack.count() - first, root)) return;
        const trail = new List<Span>();
        let edge: Span | null = null;
        for (let index: uint32 = first + 1; index < this.stack.count(); index += 1) {
            const step = this.stack.at(index);
            const caller = this.stack.at(index - 1);
            if (step.kind === "Initializer" && caller.kind === "Demand"
                && step.declaration.index() === caller.declaration.index()) continue;
            if (step.kind !== "Initializer") typeCycle = false;
            if (edge === null) edge = syntax.span(step.source);
            else trail.append(syntax.span(step.source));
        }
        if (edge === null) edge = syntax.span(site);
        else trail.append(syntax.span(site));
        reports.report(Finding.constant(typeCycle ? "CONST01" : "CONST02", root, edge, trail));
    }

    advance(this: mut<Preparation>): void {
        if (this.application !== null) return;
        if (this.waiting === null) {
            const finished = this.stack.pop();
            if (finished.kind === "Demand") this.states.insert(finished.declaration.index(), settled, 0);
            else if (finished.kind === "Initializer") this.states.insert(finished.declaration.index(), typed, 0);
            else finished.instance.finish(finished.valid);
        } else {
            this.begin(this.waiting);
            this.waiting = null;
        }
    }
}
