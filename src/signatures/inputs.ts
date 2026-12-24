import { TypeParameter } from "../syntax/type-syntax.js";
import { typeHeadName, typeNameRole } from "../syntax/leaves.js";
import { Call } from "../syntax/expression.js";
import { Identifier } from "../syntax/production.js";
import { TypeAlias, ModuleConstant } from "../syntax/declaration.js";
import { evaluated } from "../names/destructuring.js";
import { bodyOf } from "../names/locals.js";
import { parameters, typeParameters } from "../names/inputs.js";
import { is, Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { type ConstantValue, type Family, type TypeBinder, typeSource } from "../names/symbol.js";
import { Id } from "../base/id.js";
import { chargeDependency } from "../diagnostics/dimensions.js";
import type { Bindings } from "../names/scopes.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId, type Node } from "../syntax/node.js";
import type { Reports } from "../diagnostics/reports.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";

import type { DiagnosticCode } from "../diagnostics/detail.js";
import type { Dimension } from "../platform/vocabulary.js";
import type { TypeId } from "../types/type-rows.js";

export type HeaderId = Id<HeaderTask>;

export class BinderDomain implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;

    constructor(declaration: DeclarationId) { this.declaration = declaration; }
}

export class DeclarationHeader implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;

    constructor(declaration: DeclarationId) { this.declaration = declaration; }
}

export type Subject = BinderDomain | DeclarationHeader;

export function ownerOf(subject: Subject): DeclarationId {
    if (is<BinderDomain>(subject)) return subject.declaration;
    return subject.declaration;
}

export class NeedConstant implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly constant: DeclarationId;

    constructor(site: NodeId, constant: DeclarationId) {
        this.site = site;
        this.constant = constant;
    }
}

export class NeedHeader implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly header: HeaderId;

    constructor(site: NodeId, header: HeaderId) {
        this.site = site;
        this.header = header;
    }
}

export type Prerequisite = NeedConstant | NeedHeader;

export class Pending implements ImplicitlyCopyable {
    readonly task: HeaderId;
    readonly position: uint32;
    readonly input: Prerequisite;

    constructor(task: HeaderId, position: uint32, input: Prerequisite) {
        this.task = task;
        this.position = position;
        this.input = input;
    }

    site(): NodeId {
        const input = this.input;
        if (is<NeedConstant>(input)) return input.site;
        return input.site;
    }
}

export class Finished implements ImplicitlyCopyable {
    readonly header: Subject;

    constructor(header: Subject) { this.header = header; }
}

export class Refused implements ImplicitlyCopyable {
    readonly dimension: Dimension;

    constructor(dimension: Dimension) { this.dimension = dimension; }
}

export class Failed implements ImplicitlyCopyable {
    readonly reason: DiagnosticCode | Refused;
    readonly site: NodeId;

    constructor(reason: DiagnosticCode | Refused, site: NodeId) {
        this.reason = reason;
        this.site = site;
    }
}

export type HeaderState = Pending | Finished | Failed;

export class ConstantAnswer implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly term: TypeId;

    constructor(declaration: DeclarationId, term: TypeId) {
        this.declaration = declaration;
        this.term = term;
    }
}

export type Answer = ConstantAnswer | HeaderId | Failed;

export class PrerequisiteAnswer implements ImplicitlyCopyable {
    readonly request: Pending;
    readonly answer: Answer;

    constructor(request: Pending, answer: Answer) {
        this.request = request;
        this.answer = answer;
    }
}

export class HeaderTask {
    readonly subject: Subject;
    inputs: List<Prerequisite>;
    state: HeaderState;

    constructor(id: HeaderId, subject: Subject, input: Prerequisite) {
        this.subject = subject;
        this.inputs = createList<Prerequisite>();
        this.state = new Pending(id, 0, input);
    }
}

export class HeaderInputs {
    private tasks: List<HeaderTask>;
    private arguments: List<NeedConstant>;
    private sites: PairIndex;
    private consumers: PairIndex;
    private declarations: PairIndex;
    private binders: PairIndex;

    constructor() {
        this.tasks = createList<HeaderTask>();
        this.arguments = createList<NeedConstant>();
        this.sites = new PairIndex();
        this.consumers = new PairIndex();
        this.declarations = new PairIndex();
        this.binders = new PairIndex();
    }

    count(): uint32 { return rowCount(this.tasks); }
    argumentCount(): uint32 { return rowCount(this.arguments); }
    argument(position: uint32): NeedConstant { return rowAt(this.arguments, position); }

    input(site: NodeId): NeedConstant | null {
        const index = this.sites.lookup(site.position, 0);
        return index === null ? null : this.argument(index);
    }

    consumer(site: NodeId): uint32 | null { return this.consumers.lookup(site.position, 0); }

    private request(this: mut<HeaderInputs>, need: NeedConstant, owner: DeclarationId | null): void {
        if (owner !== null) this.consumers.insert(need.site.position, 0, owner.position);
        const index = this.argumentCount();
        if (this.sites.insert(need.site.position, 0, index) === null) appendRow(this.arguments, need);
    }

    state(id: HeaderId): HeaderState { return rowAt(this.tasks, id.position).state; }
    subject(id: HeaderId): Subject { return rowAt(this.tasks, id.position).subject; }

    private lookup(subject: Subject): HeaderId | null {
        const owner = ownerOf(subject).position;
        const index = is<BinderDomain>(subject) ? this.binders.lookup(owner, 0) : this.declarations.lookup(owner, 0);
        return index === null ? null : new Id<HeaderTask>(index);
    }

    forDeclaration(id: DeclarationId): HeaderId | null { return this.lookup(new DeclarationHeader(id)); }

    pending(id: DeclarationId): boolean {
        const key = this.forDeclaration(id);
        return key !== null && is<Pending>(this.state(key));
    }

    require(request: Pending): Prerequisite {
        const current = this.state(request.task);
        if (!is<Pending>(current) || current.position !== request.position || !current.site().same(request.site())) {
            throw new Error("Stale header answer");
        }
        return current.input;
    }

    fail(this: mut<HeaderInputs>, request: Pending, cause: Failed): Failed {
        this.require(request);
        editRow(this.tasks, request.task.position).state = cause;
        return cause;
    }

    advance(this: mut<HeaderInputs>, request: Pending): Pending | null {
        this.require(request);
        let task = editRow(this.tasks, request.task.position);
        const next = request.position + 1;
        if (next === rowCount(task.inputs)) return null;
        const result = new Pending(request.task, next, rowAt(task.inputs, next));
        task.state = result;
        return result;
    }

    finish(this: mut<HeaderInputs>, request: Pending): Finished {
        this.require(request);
        let task = editRow(this.tasks, request.task.position);
        if (request.position + 1 !== rowCount(task.inputs)) throw new Error("Unanswered header prerequisite");
        const result = new Finished(task.subject);
        task.state = result;
        return result;
    }

    assertComplete(): void {
        for (let index: uint32 = 0; index < this.count(); index += 1) {
            if (!is<Finished>(rowAt(this.tasks, index).state)) throw new Error("Incomplete header task");
        }
    }

    private add(this: mut<HeaderInputs>, subject: Subject, input: Prerequisite): void {
        const next = this.count();
        const owner = ownerOf(subject).position;
        const prior = is<BinderDomain>(subject) ? this.binders.insert(owner, 0, next) : this.declarations.insert(owner, 0, next);
        if (prior === null) appendRow(this.tasks, new HeaderTask(new Id<HeaderTask>(next), subject, input));
        appendRow(editRow(this.tasks, prior ?? next).inputs, input);
    }

    // An overload may use the type at this same site. Queue the value without choosing a binder.
    private choices(this: mut<HeaderInputs>, bindings: Bindings, site: NodeId, call: Call,
        owner: DeclarationId | null, reports: mut<Reports>): boolean {
        if (call.typeArguments === null) return true;
        const family = bindings.callTarget(site);
        if (!is<Family>(family) || family.count() < 2) return true;
        const syntax = bindings.syntax();
        const list = call.typeArguments.of(site);
        const count = syntax.childCount(list);
        for (let i: uint32 = 0; i < count; i += 1) {
            const argument = syntax.child(list, i);
            const source = bindings.inputSource(argument);
            if (!is<ConstantValue>(source)) continue;
            for (let j: uint32 = 0; j < family.count(); j += 1) {
                if (!reports.admitWork(chargeDependency, 1, syntax.span(argument))) return false;
                const definition = bindings.definition(bindings.overload(family, j));
                const inputs = parameters(syntax, definition);
                if (inputs === null || inputs.count !== call.inputs.count) continue;
                const binders = typeParameters(syntax, definition);
                if (binders === null || syntax.childCount(binders) < count) continue;
                if (bindings.staticBound(syntax.child(binders, i)) === null) continue;
                this.request(new NeedConstant(argument, source.owner), owner);
                break;
            }
        }
        return true;
    }

    private collect(this: mut<HeaderInputs>, bindings: Bindings, subject: Subject, first: uint32,
        end: uint32, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const id = ownerOf(subject);
        if (!reports.admitWork(chargeDependency, end - first, syntax.span(bindings.nameNode(id)))) return false;
        const definition = bindings.definition(id);
        const kind = syntax.production(definition);
        const consumer = is<ModuleConstant>(kind) ? id : null;
        const block = bodyOf(syntax, definition);
        const body = block === null ? end : block.position;
        for (let position = first; position < end; position += 1) {
            const site = new Id<Node>(position);
            const form = syntax.production(site);
            const runs = position >= body || (is<ModuleConstant>(kind) && evaluated(syntax, definition, kind, position));
            if (is<DeclarationHeader>(subject) && is<TypeParameter>(form) && bindings.staticBound(site) !== null) {
                position = syntax.subtreeEnd(site) - 1;
                continue;
            }
            if (runs && is<Call>(form) && !this.choices(bindings, site, form, consumer, reports)) return false;
            if (!is<Identifier>(form) || (!form.role.same(typeNameRole) && !form.role.same(typeHeadName))) continue;
            if (bindings.staticInput(site) !== null) {
                const source = bindings.inputSource(site);
                if (is<ConstantValue>(source)) {
                    const need = new NeedConstant(site, source.owner);
                    if (runs) this.request(need, consumer);
                    else this.add(subject, need);
                }
                continue;
            }
            const target = bindings.sourceType(site);
            if (target === null || is<TypeBinder>(target)) continue;
            const dependency = is<TypeAlias>(syntax.production(typeSource(target).site)) ? this.forDeclaration(typeSource(target).owner)
                : this.lookup(new BinderDomain(typeSource(target).owner));
            if (dependency !== null) this.add(subject, new NeedHeader(site, dependency));
        }
        return true;
    }

    domains(this: mut<HeaderInputs>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        if (!bindings.hasInputCandidates()) return true;
        const list = typeParameters(syntax, bindings.definition(id));
        if (list === null) return true;
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            const bound = bindings.staticBound(syntax.child(list, slot));
            if (bound === null || syntax.childCount(bound) !== 2) continue;
            if (!this.collect(bindings, new BinderDomain(id), syntax.child(bound, 1).position, syntax.subtreeEnd(bound), reports)) return false;
        }
        return true;
    }

    waitsForDomain(id: DeclarationId): boolean { return this.lookup(new BinderDomain(id)) !== null; }

    declaration(this: mut<HeaderInputs>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        if (!bindings.hasInputCandidates()) return true;
        const domain = this.lookup(new BinderDomain(id));
        if (domain !== null) this.add(new DeclarationHeader(id), new NeedHeader(bindings.nameNode(id), domain));
        return this.collect(bindings, new DeclarationHeader(id), bindings.definition(id).position, bindings.extent(id), reports);
    }
}
