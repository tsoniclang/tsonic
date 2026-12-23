import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { Table } from "../base/table.js";
import { issueBIND01, issueBIND02, issueBIND04, issueLINK03, issueLINK06, issueLINK10, issueOP01, issueSIG08,
    issueSIG10 } from "../diagnostics/codes.js";
import { chargeBinding } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import { PairIndex } from "../base/pair-index.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, is, type borrow, type mut, type uint32 } from "../platform/core.js";
import { Siblings } from "../syntax/children.js";
import { Constructor, Contract, Parameter, Routine } from "../syntax/declaration.js";
import { contractClass, ordinaryParameter, routineMethod, sequenceOriginMap,
    sequenceTypeArguments } from "../syntax/declaration-roles.js";
import { Arrow, Call, Member, Unary } from "../syntax/expression.js";
import { constructorNameRole, decoratorNameRole, literalThis, operatorBaseName, typeHeadName,
    openExtent, StaticAtom, typeNameRole, valueNameRole, type Literal } from "../syntax/leaves.js";
import type { Node, NodeId, NodeList } from "../syntax/node.js";
import { unaryGroupedExpression } from "../syntax/operation-roles.js";
import { operatorKey } from "../syntax/operators.js";
import { Identifier } from "../syntax/production.js";
import { Block, ForEach, ForLoop, Handler } from "../syntax/statement.js";
import type { Span } from "../source/span.js";
import type { Syntax } from "../syntax/tree.js";
import { ArrayType, GroupedType, TypeApplication, TypeSequence } from "../syntax/type-syntax.js";
import { Captures } from "./captures.js";
import { typeRole, valueRole, type CoreDeclaration } from "./core.js";
import { Scopes, nameId, spelling, type Declaration, type DeclarationId, pointed, type PointedName } from "./declaration.js";
import { Inputs, parameters, typeParameters } from "./inputs.js";
import { MissingMember, type Links } from "./links.js";
import { LexicalNames, Region } from "./locals.js";
import { Operators, type Declarations } from "./members.js";
import { namespaceNamed } from "./namespaces.js";
import { Absence, BinderValue, ClassValue, ConstantValue, DeclaredType, Family, LocalValue, NamespaceValue, ParameterValue,
    firstSource, type Targets, type TypeTarget, type ValueBinding } from "./symbol.js";

function ungroup(syntax: Syntax, site: NodeId): NodeId {
    let node = site;
    while (true) {
        const data = syntax.production(node);
        if (!is<Unary>(data) || !data.operator.same(unaryGroupedExpression)) return node;
        node = data.operand.of(node);
    }
}

function variableName(syntax: Syntax, node: NodeId): boolean {
    const data = syntax.production(node);
    return is<Identifier>(data) && data.role.same(valueNameRole);
}

export function missingValue(syntax: Syntax, links: Links, site: NodeId, reports: mut<Reports>): null {
    const key = nameId(syntax, site);
    if (links.broken(key, false)) return null;
    const imported = links.importedType(key);
    const label = spelling(syntax, site);
    reports.report(imported === null ? Finding.named(issueBIND04, syntax.span(site), label, null)
        : Finding.named(issueLINK06, syntax.span(site), label, syntax.span(imported)));
    return null;
}

export class Resolution {
    scopes: Scopes;
    owners: Table<Node, DeclarationId | null>;
    inputs: Inputs;
    values: Table<Node, ValueBinding | null>;
    // The places of `n.read`, `n.File` and `new n.File`.
    pointed: PairIndex;
    required: PairIndex;
    captures: Captures;
    operators: Operators;
    decorators: Table<Declaration, CoreDeclaration | null>;

    constructor(syntax: Syntax) {
        this.scopes = new Scopes(syntax);
        this.owners = new Table<Node, DeclarationId | null>();
        this.inputs = new Inputs();
        this.values = new Table<Node, ValueBinding | null>();
        this.pointed = new PairIndex();
        this.required = new PairIndex();
        this.captures = new Captures();
        this.operators = new Operators();
        this.decorators = new Table<Declaration, CoreDeclaration | null>();
    }

    callTarget(syntax: Syntax, call: NodeId): ValueBinding | null {
        const site = ungroup(syntax, syntax.child(call, 0));
        return this.named(syntax, site) ? this.values.at(site) : null;
    }

    // Whether the node is a name for a value: `read`, or `n.read` with a module `n`.
    named(syntax: Syntax, site: NodeId): boolean {
        return variableName(syntax, site) || this.pointed.lookup(site.position, 0) !== null;
    }

    indexFactory(syntax: Syntax, call: NodeId): CoreDeclaration | null {
        const node = ungroup(syntax, syntax.child(call, 0));
        const member = syntax.production(node);
        if (!is<Member>(member) || spelling(syntax, member.name.of(node)) !== "from") return null;
        const base = ungroup(syntax, member.receiver.of(node));
        if (!variableName(syntax, base)) return null;
        const value = this.values.at(base);
        return is<CoreDeclaration>(value) && value.isIndex() ? value : null;
    }
}

// The cursor visits each node once in preorder. Only the resolution tables
// outlive this walk. A later pass cannot mutate a scope or observe the cursor.
export class Resolver {
    private readonly syntax: borrow<Syntax, syntax>;
    private readonly links: borrow<Links, links>;
    private declared: mut<Declarations, declared>;
    private rows: mut<Resolution, rows>;
    private reports: mut<Reports, reports>;
    private locals: LexicalNames;
    private arrows: NodeList;
    private missing: NodeList;
    private next: uint32;
    private pendingArrow: NodeId | null;
    private inlineCall: NodeId | null;
    private pendingCatch: NodeId | null;
    private pendingCall: NodeId | null;
    private patternCall: NodeId | null;
    private patternEnd: uint32;

    constructor(syntax: Syntax, declared: mut<Declarations>, links: Links, rows: mut<Resolution>, reports: mut<Reports>) {
        this.syntax = syntax;
        this.declared = declared;
        this.links = links;
        this.rows = rows;
        this.reports = reports;
        this.locals = new LexicalNames();
        this.arrows = new IdList<Node>();
        this.missing = new IdList<Node>();
        this.next = 0;
        this.pendingArrow = null;
        this.inlineCall = null;
        this.pendingCatch = null;
        this.pendingCall = null;
        this.patternCall = null;
        this.patternEnd = 0;
    }

    private moduleValue(site: NodeId): ValueBinding | null {
        const name = nameId(this.syntax, site);
        const value = this.links.value(this.declared.heads, name, false);
        if (value !== null) return value;
        if (this.links.broken(name, false) || this.links.importedType(name) !== null) return null;
        const label = spelling(this.syntax, site);
        if (label === "undefined") return new Absence();
        return valueRole(this.declared.heads.core.lookup(label));
    }

    private operator(this: mut<Resolver>, method: DeclarationId, site: NodeId): boolean {
        const syntax: borrow<Syntax> = this.syntax;
        const table = this.moduleValue(site);
        this.rows.values.exchange(site, table);
        const row = this.declared.rows.at(method);
        const owner = row.parent;
        if (owner === null) throw new Error("Operator outside a class");
        if (table === null) {
            missingValue(syntax, this.links, site, this.reports);
            return !this.reports.stopped();
        }
        if (!is<CoreDeclaration>(table) || !table.isOperatorTable()) {
            const first = firstSource(table);
            const original = first === null ? null : syntax.span(this.declared.rows.at(first).name);
            return this.reports.report(Finding.plain(issueOP01, syntax.span(site), original));
        }
        const slot = operatorKey(spelling(syntax, row.name));
        if (slot === null) return this.reports.report(Finding.plain(issueOP01, syntax.span(row.name), syntax.span(site)));
        this.rows.operators.register(this.declared.heads, owner, method, slot, table.id);
        return true;
    }

    private decorator(this: mut<Resolver>, owner: DeclarationId, site: NodeId): boolean {
        const value = this.moduleValue(site);
        this.rows.values.exchange(site, value);
        const syntax: borrow<Syntax> = this.syntax;
        const target = syntax.production(syntax.definition(owner.position));
        const reference = is<Contract>(target) && target.role.same(contractClass);
        const method = is<Routine>(target) && target.modifiers.role.same(routineMethod);
        if (is<CoreDeclaration>(value) && ((reference && value.isReferenceDecorator())
            || (method && (value.isDropDecorator() || value.isFinishDecorator())))) {
            this.rows.decorators.exchange(owner, value);
            return true;
        }
        const name = nameId(syntax, site);
        if (this.links.broken(name, false)) return true;
        const first = firstSource(value);
        const origin = first !== null ? this.declared.rows.at(first).name
            : is<Absence>(value) ? null : this.links.importedType(name);
        return this.reports.report(Finding.invalidDecorator(syntax.span(site), spelling(syntax, site),
            origin === null ? null : syntax.span(origin)));
    }

    private through(this: mut<Resolver>, space: NamespaceValue, name: string, span: Span): Targets | null {
        const found = this.links.member(this.syntax, this.declared.heads, space, name);
        if (!is<MissingMember>(found)) return found;
        const module = space.module;
        const left = this.syntax.items.left(this.syntax.file(module.position).parsed.unit().key(), name);
        if (left !== null) {
            this.reports.report(Finding.unavailable(issueLINK10, span, name, this.syntax.items.omission(left).reason));
            return null;
        }
        const hidden = found.hidden;
        this.reports.report(Finding.named(issueLINK03, span, name, hidden === null ? null : this.syntax.span(hidden)));
        return null;
    }

    private pointedValue(this: mut<Resolver>, site: NodeId, space: NamespaceValue, name: string, span: Span): ValueBinding | null {
        this.rows.pointed.insert(site.position, 0, 0);
        const found = this.through(space, name, span);
        if (found === null) return null;
        const value = space.typeOnly ? null : found.value;
        if (value === null) {
            this.reports.report(Finding.named(issueLINK06, span, name, this.syntax.span(space.site)));
            return null;
        }
        this.rows.values.exchange(site, value);
        return value;
    }

    // The module that a name before a point denotes, unless a local name hides it.
    private spaceOf(owner: DeclarationId, node: NodeId): NamespaceValue | null {
        const value = variableName(this.syntax, node) ? this.value(owner, node) : null;
        return is<NamespaceValue>(value) ? value : null;
    }

    private behindModule(owner: DeclarationId, node: NodeId): boolean {
        const data = this.syntax.production(node);
        return is<Member>(data) && this.spaceOf(owner, data.receiver.of(node)) !== null;
    }

    private member(this: mut<Resolver>, owner: DeclarationId, site: NodeId, data: Member): boolean {
        const space = this.spaceOf(owner, data.receiver.of(site));
        if (space === null) return true;
        const name = data.name.of(site);
        const label = spelling(this.syntax, name);
        const span = this.syntax.span(name);
        this.pointedValue(site, space, label, span);
        return !this.reports.stopped();
    }

    // `new n.File()`
    private constructorName(this: mut<Resolver>, site: NodeId, written: PointedName): ValueBinding | null {
        const syntax: borrow<Syntax> = this.syntax;
        const space = namespaceNamed(syntax, this.links, this.declared.heads, site, written.space);
        const span = syntax.span(site);
        if (space !== null) return this.pointedValue(site, space, written.name, span);
        this.rows.pointed.insert(site.position, 0, 0);
        this.unknownSpace(site, written);
        return null;
    }

    private unknownSpace(this: mut<Resolver>, site: NodeId, written: PointedName): void {
        const key = this.syntax.fileOf(site).findName(written.space);
        if (key !== null && this.links.broken(key, false)) return;
        this.reports.report(Finding.named(issueBIND02, this.syntax.span(site), written.space, null));
    }

    private pointedType(this: mut<Resolver>, site: NodeId, written: PointedName): Targets | null {
        const syntax: borrow<Syntax> = this.syntax;
        const space = namespaceNamed(syntax, this.links, this.declared.heads, site, written.space);
        const span = syntax.span(site);
        if (space !== null) return this.through(space, written.name, span);
        this.unknownSpace(site, written);
        return null;
    }

    // `Grid<n.size>`: a constant behind a module.
    private pointedConstant(this: mut<Resolver>, site: NodeId, written: PointedName, binder: NodeId | null): void {
        const space = namespaceNamed(this.syntax, this.links, this.declared.heads, site, written.space);
        if (space === null || space.typeOnly) return;
        const found = this.links.member(this.syntax, this.declared.heads, space, written.name);
        const value = found === null || is<MissingMember>(found) ? null : found.value;
        if (is<ConstantValue>(value)) this.rows.inputs.add(site, value, binder);
    }

    private candidate(this: mut<Resolver>, owner: DeclarationId, site: NodeId, binder: NodeId | null): void {
        const syntax: borrow<Syntax> = this.syntax;
        const data = syntax.production(site);
        if (!is<Identifier>(data) || !data.role.same(typeNameRole) || this.rows.inputs.wildcard(site) !== null) return;
        if (binder !== null && syntax.childCount(binder) !== 2) return;
        const written = pointed(syntax.spelling(site, data));
        if (written !== null) {
            this.pointedConstant(site, written, binder);
            return;
        }
        const name = syntax.nameId(site, data);
        const local = this.locals.resolve(name);
        const slot = this.rows.inputs.parameters.lookup(syntax.definition(owner.position).position, name.position);
        if (local !== null) this.rows.inputs.add(site, new LocalValue(local), binder);
        else if (slot !== null) this.rows.inputs.add(site, new ParameterValue(slot), binder);
        else if (!this.rows.inputs.hidesConstant(syntax, owner, name)) {
            const value = this.moduleValue(site);
            if (is<ConstantValue>(value)) this.rows.inputs.add(site, value, binder);
        }
    }

    private extent(this: mut<Resolver>, owner: DeclarationId, site: NodeId): void {
        this.rows.inputs.markExtent(site);
        this.candidate(owner, site, null);
    }

    private argumentsOf(this: mut<Resolver>, owner: DeclarationId, list: NodeId, formal: NodeId | null,
        offset: uint32): void {
        const count = this.syntax.childCount(list);
        if (formal !== null && count !== this.syntax.childCount(formal) + offset) return;
        for (let index = offset; index < count; index += 1) {
            const binder = formal === null ? null : this.syntax.child(formal, index - offset);
            const site = this.syntax.child(list, index);
            this.candidate(owner, site, binder);
        }
    }

    private origin(this: mut<Resolver>, site: NodeId, start: NodeId): boolean {
        const end = this.syntax.subtreeEnd(site);
        if (!this.reports.admitWork(chargeBinding, end - start.position, this.syntax.span(site))) return false;
        for (let term = start.position; term < end; term += 1) this.rows.inputs.origins.insert(term, 0, site.position);
        return true;
    }

    private application(this: mut<Resolver>, owner: DeclarationId, site: NodeId, type: TypeTarget): boolean {
        if (!is<TypeApplication>(this.syntax.production(site))) return true;
        const count = this.syntax.childCount(site);
        if (is<CoreDeclaration>(type)) {
            if ((type.isBorrowAccess() || type.isMutableAccess() || type.isOriginContract()) && count >= 3) {
                const first = this.syntax.child(site, 2);
                return this.origin(site, first);
            }
            if (type.isIndex() && count === 2) {
                const size = this.syntax.child(site, 1);
                this.extent(owner, size);
            }
        } else if (is<DeclaredType>(type)) {
            const list = typeParameters(this.syntax, type.site);
            if (list !== null) this.argumentsOf(owner, site, list, 1);
        }
        return true;
    }

    private unknown(this: mut<Resolver>, site: NodeId): boolean {
        return this.reports.report(Finding.named(issueBIND02, this.syntax.span(site), spelling(this.syntax, site), null));
    }

    private typeName(this: mut<Resolver>, owner: DeclarationId, site: NodeId, data: Identifier): boolean {
        const name = this.syntax.nameId(site, data);
        const label = this.syntax.spelling(site, data);
        if (site.position < this.patternEnd && label === "_") {
            return this.rows.inputs.wildcard(site) !== null
                || this.reports.report(Finding.plain(issueSIG10, this.syntax.span(site), null));
        }
        const written = pointed(label);
        let target: TypeTarget | null = null;
        if (written !== null) {
            const found = this.pointedType(site, written);
            if (found === null) return !this.reports.stopped();
            target = found.type;
        } else target = this.rows.inputs.variable(this.syntax, owner, name) ?? this.links.type(this.declared.heads, name);
        if (target === null && this.links.broken(name, false)) return true;
        if (target === null) target = typeRole(this.declared.heads.core.lookup(label));
        if (target === null) {
            if (this.rows.inputs.pending(site)) this.missing.append(site);
            else if (this.rows.inputs.source(this.syntax, site) === null) return this.unknown(site);
            return true;
        }
        this.rows.inputs.types.exchange(site, target);
        if (!data.role.same(typeHeadName)) return true;
        return this.application(owner, new Id<Node>(site.position - 1), target);
    }

    private value(owner: DeclarationId, site: NodeId): ValueBinding | null {
        const name = nameId(this.syntax, site);
        const local = this.locals.resolve(name);
        if (local !== null) return new LocalValue(local);
        const definition = this.syntax.definition(owner.position);
        const slot = this.rows.inputs.parameters.lookup(definition.position, name.position);
        if (slot !== null) return new ParameterValue(slot);
        const binder = this.rows.inputs.staticParameter(this.syntax, owner, name);
        return binder === null ? this.moduleValue(site) : new BinderValue(binder.site);
    }

    private constructorInputs(this: mut<Resolver>, owner: DeclarationId, site: NodeId, value: ValueBinding | null): void {
        const application = new Id<Node>(site.position - 1);
        if (is<ClassValue>(value)) {
            const list = typeParameters(this.syntax, this.syntax.definition(value.owner.position));
            if (list !== null) this.argumentsOf(owner, application, list, 1);
        } else if (is<CoreDeclaration>(value) && value.isIndex() && this.syntax.childCount(application) === 2) {
            const size = this.syntax.child(application, 1);
            this.extent(owner, size);
        }
    }

    private identifier(this: mut<Resolver>, owner: DeclarationId, site: NodeId, data: Identifier): boolean {
        const role = data.role;
        if (role.same(operatorBaseName)) return this.operator(owner, site);
        if (role.same(decoratorNameRole)) return this.decorator(owner, site);
        if (role.same(typeNameRole) || role.same(typeHeadName)) return this.typeName(owner, site, data);
        if (!role.same(valueNameRole) && !role.same(constructorNameRole)) return true;
        const written = role.same(constructorNameRole) ? pointed(this.syntax.spelling(site, data)) : null;
        const value = written === null ? this.value(owner, site) : this.constructorName(site, written);
        if (this.reports.stopped()) return false;
        this.rows.values.exchange(site, value);
        if (is<CoreDeclaration>(value) && value.isComptimeOperation()) this.rows.required.insert(owner.position, 0, 0);
        if (role.same(constructorNameRole)) this.constructorInputs(owner, site, value);
        else if (this.arrows.count() !== 0) {
            const root = is<LocalValue>(value) ? value.site : is<ParameterValue>(value)
                ? this.rows.inputs.valueParameter(this.syntax, owner, this.syntax.nameId(site, data)) : null;
            if (root !== null) return this.rows.captures.record(this.syntax, this.arrows, site, root, this.reports);
        }
        return true;
    }

    private markCall(this: mut<Resolver>, owner: DeclarationId, site: NodeId, call: Call): void {
        const head = ungroup(this.syntax, call.callee.of(site));
        const direct = variableName(this.syntax, head) || this.behindModule(owner, head);
        if (call.typeArguments !== null) {
            const data = this.syntax.production(head);
            const receiver = is<Member>(data) ? ungroup(this.syntax, data.receiver.of(head)) : null;
            if (direct || (receiver !== null && (variableName(this.syntax, receiver) || this.behindModule(owner, receiver)))) {
                this.pendingCall = site;
            }
        } else if (direct && call.inputs.count === 1) {
            const argument = ungroup(this.syntax, this.syntax.child(site, call.inputs.first));
            if (is<Arrow>(this.syntax.production(argument))) this.inlineCall = site;
        }
    }

    private typeArguments(this: mut<Resolver>, owner: DeclarationId, site: NodeId): void {
        const call = this.pendingCall;
        this.pendingCall = null;
        if (call !== null) {
            const target = this.rows.callTarget(this.syntax, call);
            if (is<Family>(target) && target.count() === 1) {
                const binding = this.syntax.definition(target.first.position);
                const formals = typeParameters(this.syntax, binding);
                this.argumentsOf(owner, site, formals, 0);
                return;
            }
            if (is<CoreDeclaration>(target) && target.isPatternOperation()) {
                this.patternCall = call;
                this.patternEnd = this.syntax.subtreeEnd(site);
            } else if (target === null && this.syntax.childCount(site) === 1 && this.rows.indexFactory(this.syntax, call) !== null) {
                const size = this.syntax.child(site, 0);
                this.extent(owner, size);
                return;
            }
        }
        if (site.position >= this.patternEnd) this.argumentsOf(owner, site, null, 0);
    }

    private array(this: mut<Resolver>, owner: DeclarationId, site: NodeId, data: ArrayType): void {
        this.wildcards(site, new Siblings(0, data.extents.count + 1));
        for (let slot: uint32 = 0; slot < data.extents.count; slot += 1) {
            const size = this.syntax.child(site, data.extents.first + slot);
            const form = this.syntax.production(size);
            if (!is<StaticAtom>(form) || !form.same(openExtent)) this.extent(owner, size);
        }
    }

    private wildcards(this: mut<Resolver>, site: NodeId, inputs: Siblings): void {
        const call = this.patternCall;
        if (call === null || site.position >= this.patternEnd) return;
        for (let slot: uint32 = 0; slot < inputs.count; slot += 1) {
            let argument = this.syntax.child(site, inputs.first + slot);
            while (true) {
                const data = this.syntax.production(argument);
                if (is<GroupedType>(data)) argument = data.inner.of(argument);
                else {
                    if (is<Identifier>(data) && data.role.same(typeNameRole) && this.syntax.spelling(argument, data) === "_") {
                        this.rows.inputs.markWildcard(argument, call);
                    }
                    break;
                }
            }
        }
    }

    private markArrow(this: mut<Resolver>, site: NodeId, arrow: Arrow): void {
        const call = this.inlineCall;
        this.inlineCall = null;
        const target = call === null ? null : this.rows.callTarget(this.syntax, call);
        // An unsafe block executes inline and does not capture its surroundings.
        if (is<CoreDeclaration>(target) && target.isUnsafeOperation() && arrow.parameters.count === 0) return;
        this.pendingArrow = site;
    }

    private enter(this: mut<Resolver>, owner: DeclarationId, site: NodeId): boolean {
        const syntax: borrow<Syntax> = this.syntax;
        this.locals.leave(site.position);
        while (this.arrows.count() !== 0) {
            const last = this.arrows.at(this.arrows.count() - 1);
            if (syntax.subtreeEnd(last) > site.position) break;
            this.arrows.pop();
        }
        let scope = site;
        const arrow = this.pendingArrow;
        if (arrow !== null) {
            const data = syntax.production(arrow);
            if (is<Arrow>(data) && data.body.of(arrow).same(site)) {
                if (!this.locals.enter(syntax, this.rows.inputs, new Region(owner, arrow), arrow, this.reports)) return false;
                this.arrows.append(arrow);
                this.pendingArrow = null;
                scope = arrow;
            }
        }
        const data = syntax.production(site);
        if (!is<Block>(data) && !is<ForLoop>(data) && !is<ForEach>(data)) return true;
        const handler = this.pendingCatch;
        if (handler !== null) {
            if (!this.locals.enter(syntax, this.rows.inputs, new Region(owner, handler), handler, this.reports)) return false;
            this.pendingCatch = null;
            scope = handler;
        }
        return this.locals.enter(syntax, this.rows.inputs, new Region(owner, scope), site, this.reports);
    }

    private parameterNames(this: mut<Resolver>, site: NodeId): boolean {
        const syntax: borrow<Syntax> = this.syntax;
        const list = parameters(syntax, site);
        if (list === null) return true;
        for (let slot: uint32 = 0; slot < list.count; slot += 1) {
            const name = syntax.child(syntax.child(site, list.first + slot), 0);
            const prior = this.rows.inputs.parameters.insert(site.position, nameId(syntax, name).position, slot);
            if (prior === null || is<Arrow>(syntax.production(site))) continue;
            const first = syntax.child(syntax.child(site, list.first + prior), 0);
            if (!this.reports.report(Finding.plain(issueBIND01, syntax.span(name), syntax.span(first)))) return false;
        }
        return true;
    }

    private parameter(this: mut<Resolver>, owner: DeclarationId, name: NodeId): boolean {
        const syntax: borrow<Syntax> = this.syntax;
        const binder = this.rows.inputs.staticParameter(syntax, owner, nameId(syntax, name));
        if (binder === null || !binder.owner.same(owner)) return true;
        return this.reports.report(Finding.plain(issueBIND01, syntax.span(name), syntax.span(syntax.child(binder.site, 0))));
    }

    private receiver(this: mut<Resolver>, owner: DeclarationId, site: NodeId): boolean {
        if (this.arrows.count() === 0) return true;
        const definition = this.syntax.definition(owner.position);
        const data = this.syntax.production(definition);
        if (!is<Constructor>(data) && !(is<Routine>(data) && data.modifiers.role.same(routineMethod))) return true;
        return this.rows.captures.record(this.syntax, this.arrows, site, definition, this.reports);
    }

    private visit(this: mut<Resolver>, owner: DeclarationId, site: NodeId): boolean {
        if (!this.enter(owner, site)) return false;
        if (this.rows.inputs.origins.lookup(site.position, 0) !== null) return true;
        const data = this.syntax.production(site);
        if (is<Identifier>(data)) return this.identifier(owner, site, data);
        if (is<Literal>(data) && data.same(literalThis)) return this.receiver(owner, site);
        if (is<Arrow>(data)) this.markArrow(site, data);
        else if (is<Member>(data)) return this.member(owner, site, data);
        else if (is<Handler>(data)) this.pendingCatch = site;
        else if (is<Call>(data)) this.markCall(owner, site, data);
        else if (is<TypeApplication>(data)) this.wildcards(site, data.inputs);
        else if (is<ArrayType>(data)) this.array(owner, site, data);
        else if (is<TypeSequence>(data)) {
            if (data.role.same(sequenceOriginMap)) {
                if (!this.reports.report(Finding.plain(issueSIG08, this.syntax.span(site), null))) return false;
                return this.origin(site, site);
            }
            if (data.role.same(sequenceTypeArguments)) this.typeArguments(owner, site);
        } else if (is<Parameter>(data) && data.role.same(ordinaryParameter)) {
            return this.parameter(owner, data.name.of(site));
        }
        return this.parameterNames(site);
    }

    run(this: mut<Resolver>): boolean {
        let owner: DeclarationId | null = null;
        for (let position: uint32 = 0; position < this.syntax.count(); position += 1) {
            const site = new Id<Node>(position);
            while (owner !== null && this.syntax.definitionEnd(owner.position) <= position) {
                owner = this.declared.rows.at(owner).parent;
            }
            if (this.next < this.syntax.definitionCount() && this.syntax.definition(this.next).same(site)) {
                const declaration = new Id<Declaration>(this.next);
                const list = typeParameters(this.syntax, site);
                if (list !== null && !this.rows.inputs.declare(this.syntax, declaration, list, this.reports)) return false;
                owner = declaration;
                this.rows.decorators.append(null);
                this.next += 1;
            }
            this.rows.scopes.visit(this.syntax, site, this.next);
            this.rows.owners.append(owner);
            this.rows.inputs.types.append(null);
            this.rows.values.append(null);
            if (owner !== null && !this.visit(owner, site)) return false;
        }
        for (let index: uint32 = 0; index < this.missing.count(); index += 1) {
            const site = this.missing.at(index);
            if (this.rows.inputs.staticInput(this.syntax, site) === null && !this.unknown(site)) return false;
        }
        return true;
    }
}
