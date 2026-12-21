import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId, NodeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import { Error, type ImplicitlyCopyable, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";

export class HeaderId implements ImplicitlyCopyable {
    private readonly position: uint32;
    constructor(position: uint32) { this.position = position; }
    index(): uint32 { return this.position; }
}

class Prerequisite implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly constant: DeclarationId | null;
    readonly header: HeaderId | null;

    constructor(site: NodeId, constant: DeclarationId | null, header: HeaderId | null) {
        if ((constant === null) === (header === null)) throw new Error("Invalid signature prerequisite");
        this.site = site;
        this.constant = constant;
        this.header = header;
    }
}

export class HeaderTask {
    readonly id: HeaderId;
    readonly declaration: DeclarationId;
    readonly domain: boolean;
    inputs: List<Prerequisite>;
    next: uint32;
    done: boolean;
    failed: boolean;
    depth: uint32 | null;

    constructor(id: HeaderId, declaration: DeclarationId, domain: boolean) {
        this.id = id;
        this.inputs = createList<Prerequisite>();
        this.next = 0;
        this.done = false;
        this.failed = false;
        this.depth = null;
        this.declaration = declaration;
        this.domain = domain;
    }
}

export class HeaderInputs {
    private tasks: List<HeaderTask>;
    private byOwner: PairIndex;

    constructor() {
        this.tasks = createList<HeaderTask>();
        this.byOwner = new PairIndex();
    }

    count(): uint32 { return rowCount(this.tasks); }

    at(position: owned<uint32>): borrow<HeaderTask> { return rowAt(this.tasks, position); }

    task(id: owned<HeaderId>): borrow<HeaderTask> { return rowAt(this.tasks, id.index()); }

    edit(this: mut<HeaderInputs>, id: owned<HeaderId>): mut<HeaderTask> { return editRow(this.tasks, id.index()); }

    current(id: HeaderId): Prerequisite | null {
        const task = this.task(id);
        return task.next === rowCount(task.inputs) ? null : rowAt(task.inputs, task.next);
    }

    private lookup(id: DeclarationId, domain: boolean): HeaderId | null {
        const index = this.byOwner.lookup(id.index(), domain ? 1 : 0);
        return index === null ? null : rowAt(this.tasks, index).id;
    }

    failed(id: DeclarationId): boolean {
        const key = this.lookup(id, false);
        return key !== null && this.task(key).failed;
    }

    finish(this: mut<HeaderInputs>): void {
        if (rowCount(this.tasks) === 0) return;
        this.tasks = createList<HeaderTask>();
        this.byOwner = new PairIndex();
    }

    pending(id: owned<DeclarationId>): borrow<HeaderTask> | null {
        if (rowCount(this.tasks) === 0) return null;
        const key = this.lookup(id, false);
        if (key === null) return null;
        const task = this.task(key);
        return task.done ? null : task;
    }

    private add(this: mut<HeaderInputs>, id: DeclarationId, domain: boolean, input: Prerequisite): void {
        const next = rowCount(this.tasks);
        const prior = this.byOwner.insert(id.index(), domain ? 1 : 0, next);
        if (prior === null) appendRow(this.tasks, new HeaderTask(new HeaderId(next), id, domain));
        appendRow(editRow(this.tasks, prior ?? next).inputs, input);
    }

    private collect(this: mut<HeaderInputs>, syntax: Syntax, bindings: Bindings, id: DeclarationId,
        domain: boolean, first: uint32, end: uint32, reports: mut<Reports>): boolean {
        if (!reports.admitWork("dependency", end - first, syntax.span(bindings.nameNode(id)))) return false;
        const definition = bindings.definition(id);
        const kind = syntax.kind(definition);
        const body = kind === "ModuleConstant" ? syntax.constantValue(definition).index()
            : kind === "Function" || kind === "Method" || kind === "StaticMethod" || kind === "Constructor"
                ? syntax.body(definition).index() : end;
        for (let position = first; position < end; position += 1) {
            const site = new NodeId(position);
            const form = syntax.kind(site);
            if (!domain && form === "TypeParameter" && bindings.staticBound(site) !== null) {
                position = syntax.subtreeEnd(site) - 1;
                continue;
            }
            if (form !== "TypeName" && form !== "TypeHead") continue;
            if (bindings.staticInput(site) !== null) {
                const source = bindings.inputSource(site);
                if (position < body && source !== null && source.kind === "Constant") this.add(id, domain, new Prerequisite(site, source.owner, null));
                continue;
            }
            const target = bindings.typeBinding(site);
            if (target === null || target.kind !== "Source" || target.position !== null) continue;
            const dependency = syntax.kind(target.site) === "TypeAlias" ? this.lookup(target.owner, false)
                : this.lookup(target.owner, true);
            if (dependency !== null) this.add(id, domain, new Prerequisite(site, null, dependency));
        }
        return true;
    }

    domains(this: mut<HeaderInputs>, syntax: Syntax, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        if (!bindings.hasInputCandidates()) return true;
        const list = syntax.typeParameters(bindings.definition(id));
        if (list === null) return true;
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            const bound = bindings.staticBound(syntax.child(list, slot));
            if (bound === null || syntax.childCount(bound) !== 2) continue;
            if (!this.collect(syntax, bindings, id, true, syntax.child(bound, 1).index(), syntax.subtreeEnd(bound), reports)) return false;
        }
        return true;
    }

    waitsForDomain(id: DeclarationId): boolean { return this.lookup(id, true) !== null; }

    declaration(this: mut<HeaderInputs>, syntax: Syntax, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        if (!bindings.hasInputCandidates()) return true;
        const domain = this.lookup(id, true);
        if (domain !== null) this.add(id, false, new Prerequisite(bindings.nameNode(id), null, domain));
        return this.collect(syntax, bindings, id, false, bindings.definition(id).index(), bindings.extent(id), reports);
    }
}
