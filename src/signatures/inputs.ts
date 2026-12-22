import { is, Error, type ImplicitlyCopyable, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { type ConstantValue, type TypeBinder, typeSource } from "../names/symbol.js";
import { legacyBody, legacyConstantValue, legacyKind, legacyTypeParameters, formConstructor, formFunction,
    formMethod, formModuleConstant, formStaticMethod, formTypeAlias, formTypeHead, formTypeName,
    formTypeParameter } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { chargeDependency } from "../diagnostics/dimensions.js";
import type { Bindings } from "../names/scopes.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId, type Node } from "../syntax/node.js";
import type { Reports } from "../diagnostics/reports.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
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
        const index = this.byOwner.lookup(id.position, domain ? 1 : 0);
        return index === null ? null : rowAt(this.tasks, index).id;
    }

    failed(id: DeclarationId): boolean {
        const key = this.forDeclaration(id);
        return key !== null && this.task(key).failed;
    }

    finish(this: mut<HeaderInputs>): void {
        if (rowCount(this.tasks) === 0) return;
        this.tasks = createList<HeaderTask>();
        this.byOwner = new PairIndex();
    }

    forDeclaration(id: DeclarationId): HeaderId | null {
        return rowCount(this.tasks) === 0 ? null : this.lookup(id, false);
    }

    pending(id: DeclarationId): boolean {
        const key = this.forDeclaration(id);
        return key !== null && !this.task(key).done;
    }

    private add(this: mut<HeaderInputs>, id: DeclarationId, domain: boolean, input: Prerequisite): void {
        const next = rowCount(this.tasks);
        const prior = this.byOwner.insert(id.position, domain ? 1 : 0, next);
        if (prior === null) appendRow(this.tasks, new HeaderTask(new HeaderId(next), id, domain));
        appendRow(editRow(this.tasks, prior ?? next).inputs, input);
    }

    private collect(this: mut<HeaderInputs>, syntax: Syntax, bindings: Bindings, id: DeclarationId,
        domain: boolean, first: uint32, end: uint32, reports: mut<Reports>): boolean {
        if (!reports.admitWork(chargeDependency, end - first, syntax.span(bindings.nameNode(id)))) return false;
        const definition = bindings.definition(id);
        const kind = legacyKind(syntax, definition);
        const body = kind.same(formModuleConstant) ? legacyConstantValue(syntax, definition).position
            : kind.same(formFunction) || kind.same(formMethod) || kind.same(formStaticMethod) || kind.same(formConstructor)
                ? legacyBody(syntax, definition).position : end;
        for (let position = first; position < end; position += 1) {
            const site = new Id<Node>(position);
            const form = legacyKind(syntax, site);
            if (!domain && form.same(formTypeParameter) && bindings.staticBound(site) !== null) {
                position = syntax.subtreeEnd(site) - 1;
                continue;
            }
            if (!form.same(formTypeName) && !form.same(formTypeHead)) continue;
            if (bindings.staticInput(site) !== null) {
                const source = bindings.inputSource(site);
                if (position < body && is<ConstantValue>(source)) this.add(id, domain, new Prerequisite(site, source.owner, null));
                continue;
            }
            const target = bindings.sourceType(site);
            if (target === null || is<TypeBinder>(target)) continue;
            const dependency = legacyKind(syntax, typeSource(target).site).same(formTypeAlias) ? this.lookup(typeSource(target).owner, false)
                : this.lookup(typeSource(target).owner, true);
            if (dependency !== null) this.add(id, domain, new Prerequisite(site, null, dependency));
        }
        return true;
    }

    domains(this: mut<HeaderInputs>, syntax: Syntax, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        if (!bindings.hasInputCandidates()) return true;
        const list = legacyTypeParameters(syntax, bindings.definition(id));
        if (list === null) return true;
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            const bound = bindings.staticBound(syntax.child(list, slot));
            if (bound === null || syntax.childCount(bound) !== 2) continue;
            if (!this.collect(syntax, bindings, id, true, syntax.child(bound, 1).position, syntax.subtreeEnd(bound), reports)) return false;
        }
        return true;
    }

    waitsForDomain(id: DeclarationId): boolean { return this.lookup(id, true) !== null; }

    declaration(this: mut<HeaderInputs>, syntax: Syntax, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        if (!bindings.hasInputCandidates()) return true;
        const domain = this.lookup(id, true);
        if (domain !== null) this.add(id, false, new Prerequisite(bindings.nameNode(id), null, domain));
        return this.collect(syntax, bindings, id, false, bindings.definition(id).position, bindings.extent(id), reports);
    }
}
