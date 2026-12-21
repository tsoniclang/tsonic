import type { Constant } from "../binding/links.js";
import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId, NodeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";

class Prerequisite {
    readonly site: NodeId;
    readonly target: Constant | HeaderTask;

    constructor(site: NodeId, target: Constant | HeaderTask) {
        this.site = site;
        this.target = target;
    }
}

export class HeaderTask {
    readonly kind: "Header";
    readonly declaration: DeclarationId;
    readonly domain: boolean;
    inputs: List<Prerequisite>;
    next: uint32;
    done: boolean;
    failed: boolean;
    depth: uint32 | null;

    constructor(declaration: DeclarationId, domain: boolean) {
        this.kind = "Header";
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

    at(position: uint32): HeaderTask { return rowAt(this.tasks, position); }

    private lookup(id: DeclarationId, domain: boolean): HeaderTask | null {
        const index = this.byOwner.lookup(id.index(), domain ? 1 : 0);
        return index === null ? null : rowAt(this.tasks, index);
    }

    failed(id: DeclarationId): boolean {
        const input = this.lookup(id, false);
        return input !== null && input.failed;
    }

    finish(this: mut<HeaderInputs>): void {
        if (rowCount(this.tasks) === 0) return;
        this.tasks = createList<HeaderTask>();
        this.byOwner = new PairIndex();
    }

    pending(id: DeclarationId): HeaderTask | null {
        if (rowCount(this.tasks) === 0) return null;
        const task = this.lookup(id, false);
        return task === null || task.done ? null : task;
    }

    private add(this: mut<HeaderInputs>, id: DeclarationId, domain: boolean, site: NodeId,
        target: Constant | HeaderTask): void {
        let task = this.lookup(id, domain);
        if (task === null) {
            task = new HeaderTask(id, domain);
            this.byOwner.insert(id.index(), domain ? 1 : 0, rowCount(this.tasks));
            appendRow(this.tasks, task);
        }
        appendRow(task.inputs, new Prerequisite(site, target));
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
                if (position < body && source !== null && source.kind === "Constant") this.add(id, domain, site, source);
                continue;
            }
            const target = bindings.typeBinding(site);
            if (target === null || target.kind !== "Source" || target.position !== null) continue;
            const dependency = syntax.kind(target.site) === "TypeAlias" ? this.lookup(target.owner, false)
                : this.lookup(target.owner, true);
            if (dependency !== null) this.add(id, domain, site, dependency);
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
        if (domain !== null) this.add(id, false, bindings.nameNode(id), domain);
        return this.collect(syntax, bindings, id, false, bindings.definition(id).index(), bindings.extent(id), reports);
    }
}
