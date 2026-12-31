import type { Request } from "../../types/rows/environments.js";
import { IntersectionType, FunctionType, TypeApplication, TypeParameter } from "../../syntax/nodes/type-syntax.js";
import { typeHeadName, typeNameRole } from "../../syntax/tokens/leaves.js";
import { Call } from "../../syntax/nodes/expression.js";
import { Identifier } from "../../syntax/nodes/production.js";
import { TypeAlias, ModuleConstant } from "../../syntax/nodes/declaration.js";
import { evaluated } from "../../names/declarations/destructuring.js";
import { bodyOf } from "../../names/bindings/locals.js";
import { boundAt, boundCount, defaultOf, nextBinder } from "../../names/bindings/arguments.js";
import { parameters, typeParameters } from "../../names/bindings/inputs.js";
import { is, Error, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type ConstantValue, type Family, type TypeBinder, typeSource } from "../../names/declarations/symbol.js";
import { Id } from "../../base/identity/id.js";
import { chargeDependency } from "../../diagnostics/dimensions.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { ConstructorPlaces } from "../../names/resolution/type-order.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { type NodeId, type Node } from "../../syntax/nodes/node.js";
import type { Reports } from "../../diagnostics/reports.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";

import type { DiagnosticCode } from "../../diagnostics/detail.js";
import type { Dimension } from "../../platform/vocabulary.js";
import type { TypeId } from "../../types/rows/type-rows.js";

export function refinement(bindings: Bindings, owner: DeclarationId): NodeId | null {
    const syntax = bindings.syntax();
    const definition = bindings.definition(owner);
    const alias = syntax.production(definition);
    if (!is<TypeAlias>(alias)) {
        return null;
    }
    const root = alias.target.of(definition);
    if (!is<IntersectionType>(syntax.production(root)) || syntax.childCount(root) !== 2) {
        return null;
    }
    const site = syntax.child(root, 1);
    if (!is<TypeApplication>(syntax.production(site))) {
        return null;
    }
    const role = bindings.coreType(syntax.child(site, 0));
    return role !== null && role.isWhere() ? site : null;
}

export type HeaderId = Id<HeaderTask>;

// What a task forms of a declaration.
export class HeaderPart implements ImplicitlyCopyable {
    readonly index: uint32;

    constructor(index: uint32) {
        this.index = index;
    }
    same(other: HeaderPart): boolean {
        return this.index === other.index;
    }
}

// Domains, conditions and defaults can each have separate prerequisites.
export const domainPart = new HeaderPart(0);
export const defaultPart = new HeaderPart(1);
const headerPart = new HeaderPart(2);
export const conditionPart = new HeaderPart(3);

export class Subject implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly part: HeaderPart;

    constructor(declaration: DeclarationId, part: HeaderPart) {
        this.declaration = declaration;
        this.part = part;
    }
}

export class NeedConstant implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly constant: DeclarationId;

    constructor(site: NodeId, constant: DeclarationId) {
        this.site = site;
        this.constant = constant;
    }
}

export class NeedExpression implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly owner: DeclarationId;

    constructor(site: NodeId, owner: DeclarationId) {
        this.site = site;
        this.owner = owner;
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

export class NeedCalculation implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly request: Request;

    constructor(site: NodeId, request: Request) {
        this.site = site;
        this.request = request;
    }
}

export type Prerequisite = NeedExpression | NeedConstant | NeedHeader | NeedCalculation;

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
        if (is<NeedExpression>(input)) {
            return input.site;
        }
        if (is<NeedConstant>(input)) {
            return input.site;
        }
        if (is<NeedCalculation>(input)) {
            return input.site;
        }
        return input.site;
    }
}

export class Finished implements ImplicitlyCopyable {
    readonly header: Subject;

    constructor(header: Subject) {
        this.header = header;
    }
}

export class Refused implements ImplicitlyCopyable {
    readonly dimension: Dimension;

    constructor(dimension: Dimension) {
        this.dimension = dimension;
    }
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
    // A null state is internal to collection, waiting only for class loan layouts.
    state: HeaderState | null;

    constructor(subject: Subject) {
        this.subject = subject;
        this.inputs = createList<Prerequisite>();
        this.state = null;
    }
}

export class HeaderInputs {
    private tasks: List<HeaderTask>;
    private arguments: List<NeedConstant>;
    private sites: PairIndex;
    private consumers: PairIndex;
    private subjects: PairIndex;

    constructor() {
        this.tasks = createList<HeaderTask>();
        this.arguments = createList<NeedConstant>();
        this.sites = new PairIndex();
        this.consumers = new PairIndex();
        this.subjects = new PairIndex();
    }

    count(): uint32 {
        return rowCount(this.tasks);
    }
    argumentCount(): uint32 {
        return rowCount(this.arguments);
    }
    argument(position: uint32): NeedConstant {
        return rowAt(this.arguments, position);
    }

    input(site: NodeId): NeedConstant | null {
        const index = this.sites.lookup(site.position, 0);
        return index === null ? null : this.argument(index);
    }

    consumer(site: NodeId): uint32 | null {
        return this.consumers.lookup(site.position, 0);
    }

    private request(this: mut<HeaderInputs>, need: NeedConstant, owner: DeclarationId | null): void {
        if (owner !== null) {
            this.consumers.insert(need.site.position, 0, owner.position);
        }
        const index = this.argumentCount();
        if (this.sites.insert(need.site.position, 0, index) === null) {
            appendRow(this.arguments, need);
        }
    }

    afterLayouts(position: uint32): HeaderId | null {
        const task = rowAt(this.tasks, position);
        if (is<Finished | Failed>(task.state)) {
            return null;
        }
        for (let i: uint32 = 0; i < rowCount(task.inputs); i += 1) {
            const input: Prerequisite = rowAt(task.inputs, i);
            if (!is<NeedHeader>(input) || !is<Finished>(rowAt(this.tasks, input.header.position).state)) {
                return null;
            }
        }
        return new Id<HeaderTask>(position);
    }

    formed(this: mut<HeaderInputs>, id: HeaderId): void {
        if (this.afterLayouts(id.position) === null) {
            throw new Error("Outstanding header prerequisite");
        }
        let task = editRow(this.tasks, id.position);
        task.state = new Finished(task.subject);
    }

    state(id: HeaderId): HeaderState {
        const current = rowAt(this.tasks, id.position).state;
        if (current === null) {
            throw new Error("Class layouts are not available");
        }
        return current;
    }
    subject(id: HeaderId): Subject {
        return rowAt(this.tasks, id.position).subject;
    }

    private lookup(id: DeclarationId, part: HeaderPart): HeaderId | null {
        const index = this.subjects.lookup(id.position, part.index);
        return index === null ? null : new Id<HeaderTask>(index);
    }

    forDeclaration(id: DeclarationId): HeaderId | null {
        return this.lookup(id, headerPart);
    }

    pending(id: DeclarationId): boolean {
        const key = this.forDeclaration(id);
        return key !== null && !is<Finished>(rowAt(this.tasks, key.position).state);
    }

    require(request: Pending): Prerequisite {
        const current = this.state(request.task);
        if (!is<Pending>(current) || current.position !== request.position || !current.site().same(request.site())) {
            throw new Error("Stale header answer");
        }
        const expected = current.input;
        const supplied = request.input;
        if (is<NeedHeader>(expected)) {
            if (!is<NeedHeader>(supplied) || !expected.header.same(supplied.header)) {
                throw new Error("Stale header answer");
            }
        } else if (is<NeedCalculation>(expected)) {
            if (
                !is<NeedCalculation>(supplied) ||
                !expected.request.term.same(supplied.request.term) ||
                expected.request.environment.scope !== supplied.request.environment.scope ||
                !expected.request.node.same(supplied.request.node)
            ) {
                throw new Error("Stale header answer");
            }
        } else if (is<NeedExpression>(expected)) {
            if (!is<NeedExpression>(supplied) || !expected.owner.same(supplied.owner)) {
                throw new Error("Stale expression answer");
            }
        } else if (!is<NeedConstant>(supplied) || !expected.constant.same(supplied.constant)) {
            throw new Error("Stale header answer");
        }
        return expected;
    }

    fail(this: mut<HeaderInputs>, request: Pending, cause: Failed): Failed {
        this.require(request);
        editRow(this.tasks, request.task.position).state = cause;
        return cause;
    }

    wait(this: mut<HeaderInputs>, prior: Pending, calculation: Request): Pending {
        this.require(prior);
        let task = editRow(this.tasks, prior.task.position);
        if (prior.position + 1 !== rowCount(task.inputs)) {
            throw new Error("Outstanding header input");
        }
        const input = new NeedCalculation(prior.site(), calculation);
        appendRow<Prerequisite>(task.inputs, input);
        const next = new Pending(prior.task, prior.position + 1, input);
        task.state = next;
        return next;
    }

    advance(this: mut<HeaderInputs>, request: Pending): Pending | null {
        this.require(request);
        let task = editRow(this.tasks, request.task.position);
        const next = request.position + 1;
        if (next === rowCount(task.inputs)) {
            return null;
        }
        const result = new Pending(request.task, next, rowAt(task.inputs, next));
        task.state = result;
        return result;
    }

    finish(this: mut<HeaderInputs>, request: Pending): Finished {
        this.require(request);
        let task = editRow(this.tasks, request.task.position);
        if (request.position + 1 !== rowCount(task.inputs)) {
            throw new Error("Unanswered header prerequisite");
        }
        const result = new Finished(task.subject);
        task.state = result;
        return result;
    }

    assertComplete(): void {
        for (let index: uint32 = 0; index < this.count(); index += 1) {
            if (!is<Finished>(rowAt(this.tasks, index).state)) {
                throw new Error("Incomplete header task");
            }
        }
    }

    private reserve(this: mut<HeaderInputs>, subject: Subject): uint32 {
        const next = this.count();
        const prior = this.subjects.insert(subject.declaration.position, subject.part.index, next);
        if (prior === null) {
            appendRow(this.tasks, new HeaderTask(subject));
        }
        return prior ?? next;
    }

    private add(this: mut<HeaderInputs>, subject: Subject, input: Prerequisite): void {
        if (is<NeedHeader>(input) && is<Finished>(rowAt(this.tasks, input.header.position).state)) {
            return;
        }
        const index = this.reserve(subject);
        let task = editRow(this.tasks, index);
        if (task.state === null) {
            task.state = new Pending(new Id<HeaderTask>(index), 0, input);
        }
        appendRow(task.inputs, input);
    }

    // An overload may use the type at this same site. Queue the value without choosing a binder.
    private choices(
        this: mut<HeaderInputs>,
        bindings: Bindings,
        site: NodeId,
        call: Call,
        owner: DeclarationId | null,
        reports: mut<Reports>,
    ): boolean {
        if (call.typeArguments === null) {
            return true;
        }
        const family = bindings.callTarget(site);
        if (!is<Family>(family) || family.count() < 2) {
            return true;
        }
        const syntax = bindings.syntax();
        const list = call.typeArguments.of(site);
        const count = syntax.childCount(list);
        for (let i: uint32 = 0; i < count; i += 1) {
            const argument = syntax.child(list, i);
            if (bindings.computedExtent(argument)) {
                continue;
            }
            const source = bindings.inputSource(argument);
            if (!is<ConstantValue>(source) || bindings.associated(source.owner) !== null) {
                continue;
            }
            for (let j: uint32 = 0; j < family.count(); j += 1) {
                if (!reports.admitWork(chargeDependency, 1, syntax.span(argument))) {
                    return false;
                }
                const definition = bindings.definition(bindings.overload(family, j));
                const inputs = parameters(syntax, definition);
                if (inputs === null || inputs.count !== call.inputs.count) {
                    continue;
                }
                const binders = typeParameters(syntax, definition);
                if (binders === null || syntax.childCount(binders) < count) {
                    continue;
                }
                if (bindings.staticBound(syntax.child(binders, i)) === null) {
                    continue;
                }
                this.request(new NeedConstant(argument, source.owner), owner);
                break;
            }
        }
        return true;
    }

    private collect(
        this: mut<HeaderInputs>,
        bindings: Bindings,
        subject: Subject,
        first: uint32,
        end: uint32,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const id = subject.declaration;
        const header = subject.part.same(headerPart);
        if (!reports.admitWork(chargeDependency, end - first, syntax.span(bindings.nameNode(id)))) {
            return false;
        }
        const definition = bindings.definition(id);
        const kind = syntax.production(definition);
        const consumer = is<ModuleConstant>(kind) ? id : null;
        const block = bodyOf(syntax, definition);
        const body = block === null ? end : block.position;
        let places = new ConstructorPlaces();
        for (let position = first; position < end; position += 1) {
            const site = new Id<Node>(position);
            const form = syntax.production(site);
            const runs =
                position >= body || (is<ModuleConstant>(kind) && evaluated(syntax, definition, kind, position));
            if (is<FunctionType>(form) && (!header || is<TypeAlias>(kind))) {
                this.reserve(subject);
            }
            if (header && is<TypeParameter>(form)) {
                position = syntax.subtreeEnd(site) - 1;
                continue;
            }
            if (runs && is<Call>(form) && !this.choices(bindings, site, form, consumer, reports)) {
                return false;
            }
            if (!runs && bindings.computedExtent(site)) {
                if (is<TypeApplication>(form)) {
                    this.add(subject, new NeedExpression(site, id));
                    continue;
                }
                const member = bindings.selectedConstant(site);
                if (member !== null) {
                    this.add(subject, new NeedConstant(site, member));
                    continue;
                }
            }
            if (!is<Identifier>(form) || (!form.role.same(typeNameRole) && !form.role.same(typeHeadName))) {
                continue;
            }
            const partial = places.leavesOut(bindings, site);
            if (runs && bindings.computedExtent(site)) {
                continue;
            }
            if (bindings.staticInput(site) !== null) {
                const source = bindings.inputSource(site);
                if (is<ConstantValue>(source)) {
                    const need = new NeedConstant(site, source.owner);
                    if (runs && bindings.associated(source.owner) !== null) {
                        continue;
                    }
                    if (runs) {
                        this.request(need, consumer);
                    } else {
                        this.add(subject, need);
                    }
                }
                continue;
            }
            const target = bindings.sourceType(site);
            if (target === null || is<TypeBinder>(target)) {
                continue;
            }
            const owner = typeSource(target).owner;
            const dependency = this.lookup(
                owner,
                is<TypeAlias>(syntax.production(typeSource(target).site)) ? headerPart : domainPart,
            );
            if (dependency !== null) {
                this.add(subject, new NeedHeader(site, dependency));
            }
            if (partial) {
                const completion = this.lookup(owner, defaultPart) ?? this.lookup(owner, conditionPart);
                if (completion !== null) {
                    this.add(subject, new NeedHeader(site, completion));
                }
            }
        }
        return true;
    }

    domains(this: mut<HeaderInputs>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const list = typeParameters(syntax, bindings.definition(id));
        if (list === null) {
            return true;
        }
        let next = list.position;
        while (next < syntax.subtreeEnd(list)) {
            const binder = nextBinder(syntax, list, next);
            if (binder === null) {
                break;
            }
            next = binder.position + 1;
            const bound = bindings.staticBound(binder);
            if (bound === null || syntax.childCount(bound) !== 2) {
                continue;
            }
            if (
                !this.collect(
                    bindings,
                    new Subject(id, domainPart),
                    syntax.child(bound, 1).position,
                    syntax.subtreeEnd(bound),
                    reports,
                )
            ) {
                return false;
            }
        }
        return true;
    }

    waitsForDomain(id: DeclarationId): boolean {
        return this.lookup(id, domainPart) !== null;
    }

    conditions(this: mut<HeaderInputs>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const list = typeParameters(syntax, bindings.definition(id));
        if (list === null) {
            return true;
        }
        const subject = new Subject(id, conditionPart);
        let domain = this.lookup(id, domainPart);
        const parent = bindings.parent(id);
        let outer = parent === null ? null : this.lookup(parent, conditionPart);
        for (let i: uint32 = 0; i < syntax.childCount(list); i += 1) {
            const binder = syntax.child(list, i);
            if (bindings.staticBound(binder) !== null || boundCount(syntax, binder) === 0) {
                continue;
            }
            if (domain !== null) {
                this.add(subject, new NeedHeader(bindings.nameNode(id), domain));
                domain = null;
            }
            if (outer !== null) {
                this.add(subject, new NeedHeader(bindings.nameNode(id), outer));
                outer = null;
            }
            for (let j: uint32 = 0; j < boundCount(syntax, binder); j += 1) {
                const bound = boundAt(syntax, binder, j);
                if (!this.collect(bindings, subject, bound.position, syntax.subtreeEnd(bound), reports)) {
                    return false;
                }
            }
        }
        return true;
    }

    waitsForConditions(id: DeclarationId): boolean {
        return this.lookup(id, conditionPart) !== null;
    }

    defaults(this: mut<HeaderInputs>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const list = typeParameters(syntax, bindings.definition(id));
        if (list === null) {
            return true;
        }
        const subject = new Subject(id, defaultPart);
        let domain = this.lookup(id, conditionPart) ?? this.lookup(id, domainPart);
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            const written = defaultOf(syntax, syntax.child(list, slot));
            if (written === null) {
                continue;
            }
            if (domain !== null) {
                this.add(subject, new NeedHeader(bindings.nameNode(id), domain));
                domain = null;
            }
            if (!this.collect(bindings, subject, written.position, syntax.subtreeEnd(written), reports)) {
                return false;
            }
        }
        return true;
    }

    defaultsOf(id: DeclarationId): HeaderId | null {
        return this.lookup(id, defaultPart);
    }

    waitsForDefaults(id: DeclarationId): boolean {
        return this.defaultsOf(id) !== null;
    }

    declaration(this: mut<HeaderInputs>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
        if (
            !bindings.hasInputCandidates() &&
            this.count() === 0 &&
            !is<TypeAlias>(bindings.syntax().production(bindings.definition(id)))
        ) {
            return true;
        }
        const parent = bindings.parent(id);
        const outer = parent === null ? null : this.lookup(parent, conditionPart);
        const domain = this.lookup(id, conditionPart) ?? this.lookup(id, domainPart) ?? outer;
        const subject = new Subject(id, headerPart);
        if (domain !== null) {
            this.add(subject, new NeedHeader(bindings.nameNode(id), domain));
        }
        if (!this.collect(bindings, subject, bindings.definition(id).position, bindings.extent(id), reports)) {
            return false;
        }
        const node = refinement(bindings, id);
        if (node !== null) {
            this.add(subject, new NeedExpression(node, id));
        }
        return true;
    }
}
