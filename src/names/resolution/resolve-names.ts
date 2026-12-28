import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { issueBIND01, issueOP01, issueSIG10 } from "../../diagnostics/codes.js";
import { chargeBinding } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, is, move, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { Siblings } from "../../syntax/nodes/children.js";
import { ComputedFunction, Constructor, Contract, Parameter, Routine } from "../../syntax/nodes/declaration.js";
import { contractClass, ordinaryParameter, restParameter, routineMethod, sequenceTypeArguments } from "../../syntax/tokens/declaration-roles.js";
import { Arrow, Call, Member } from "../../syntax/nodes/expression.js";
import { constructorNameRole, decoratorNameRole, literalThis, operatorBaseName, typeHeadName,
    openExtent, StaticAtom, typeNameRole, valueNameRole, type Literal } from "../../syntax/tokens/leaves.js";
import type { Node, NodeId, NodeList } from "../../syntax/nodes/node.js";
import { operatorKey } from "../../syntax/tokens/operators.js";
import { Parts } from "../../syntax/nodes/parts.js";
import { Identifier } from "../../syntax/nodes/production.js";
import { Block, CaseTest, ForEach, ForLoop, Handler } from "../../syntax/nodes/statement.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { ArrayType, NegativeArgument, GroupedType, TypeApplication, TypeParameter, TypeSequence } from "../../syntax/nodes/type-syntax.js";
import { ambientType, ambientValue, missingValue, unknownName } from "../modules/ambient-names.js";
import type { CoreDeclaration } from "../declarations/core.js";
import { nameId, spelling, type Declaration, type DeclarationId, pointed } from "../declarations/declaration.js";
import { hasParts } from "../declarations/destructuring.js";
import { distinctFields, namesFields } from "../declarations/fields.js";
import { boundCount, requiredOf } from "../bindings/arguments.js";
import { parameters, typeNames, typeParameters } from "../bindings/inputs.js";
import type { Links } from "../modules/links.js";
import { LexicalNames, Region } from "../bindings/locals.js";
import type { Declarations } from "../bindings/members.js";
import { ClassConstants } from "./class-constants.js";
import { BehindModule } from "../modules/namespaces.js";
import { ungroup, variableName, type Resolution } from "../modules/resolution.js";
import { modeName, takesQuotes } from "../bindings/quoted.js";
import { Absence, BinderValue, ClassValue, ConstantValue, DeclaredType, Family, LocalValue, NamespaceValue, ParameterValue,
    firstSource, type TypeTarget, type ValueBinding } from "../declarations/symbol.js";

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

    private internal(site: NodeId): boolean {
        const source = this.syntax.language();
        return (source !== null && this.syntax.homeOf(site) === source) || this.syntax.fileOf(site).parsed.unit().described();
    }

    private moduleValue(site: NodeId): ValueBinding | null {
        const name = nameId(this.syntax, site);
        const value = this.links.value(this.declared.heads, name, false);
        if (value !== null) return value;
        if (this.links.broken(name, false) || this.links.importedType(name) !== null) return null;
        const label = spelling(this.syntax, site);
        if (label === "undefined") return new Absence();
        if (label === "string" || this.internal(site)) {
            const own = this.declared.heads.language(this.syntax, label);
            return own === null ? null : own.value;
        }
        return ambientValue(this.syntax, this.links, this.declared.heads, site);
    }

    private operator(this: mut<Resolver>, method: DeclarationId, site: NodeId): boolean {
        const syntax: borrow<Syntax> = this.syntax;
        const table = this.moduleValue(site);
        this.rows.values.exchange(site, table);
        const row = this.declared.rows.at(method);
        const owner = row.parent;
        if (owner === null) throw new Error("Operator outside a class");
        if (table === null) {
            missingValue(syntax, this.links, this.declared.heads, site, this.reports);
            return !this.reports.stopped();
        }
        if (!is<CoreDeclaration>(table) || !table.isOperatorTable()) {
            const first = firstSource(table);
            const original = first === null ? null : syntax.span(this.declared.rows.at(first).name);
            return this.reports.report(Finding.plain(issueOP01, syntax.span(site), original));
        }
        const slot = operatorKey(spelling(syntax, row.name));
        if (slot === null) return this.reports.report(Finding.plain(issueOP01, syntax.span(row.name), syntax.span(site)));
        this.rows.operators.register(this.declared.heads, owner, method, slot);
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
        const base = data.receiver.of(site);
        const space = this.spaceOf(owner, base);
        if (space === null) return this.classMember(owner, site, base, data.name.of(site));
        const value = new BehindModule(this.syntax, this.links, this.declared.heads).value(site, space, data.name.of(site), this.rows, this.reports);
        if (is<CoreDeclaration>(value)) this.asks(owner, site, value);
        return !this.reports.stopped();
    }

    // `Math` or `n.Math` before a point.
    private classOf(owner: DeclarationId, node: NodeId): ClassValue | null {
        const data = this.syntax.production(node);
        const space = is<Member>(data) ? this.spaceOf(owner, data.receiver.of(node)) : null;
        const value = is<Member>(data) && space !== null
            ? new BehindModule(this.syntax, this.links, this.declared.heads).passed(space, spelling(this.syntax, data.name.of(node)))
            : variableName(this.syntax, node) ? this.value(owner, node) : null;
        return is<ClassValue>(value) ? value : null;
    }

    // `Math.PI` is one name. Every other member of a class waits for the types.
    private classMember(this: mut<Resolver>, owner: DeclarationId, site: NodeId, base: NodeId, name: NodeId): boolean {
        const head = this.classOf(owner, base);
        if (head === null) return true;
        const constants = new ClassConstants(this.syntax, this.links, this.declared);
        const value = constants.named(head.owner, spelling(this.syntax, name));
        if (value === null) return true;
        this.rows.behind(site, constants.accessible(owner, value, name, this.reports) ? value : null);
        return !this.reports.stopped();
    }

    private candidate(this: mut<Resolver>, owner: DeclarationId, site: NodeId, binder: NodeId | null): void {
        const syntax: borrow<Syntax> = this.syntax;
        const data = syntax.production(site);
        if (is<Member>(data)) this.rows.inputs.expression(syntax, site);
        if (!is<Identifier>(data) || !data.role.same(typeNameRole) || this.rows.inputs.wildcard(site) !== null) return;
        if (binder !== null && boundCount(syntax, binder) !== 1) return;
        const written = pointed(syntax.spelling(site, data));
        if (written !== null) {
            new ClassConstants(syntax, this.links, this.declared).input(this.rows.inputs, this.locals, written, site, binder);
            return;
        }
        const name = syntax.nameId(site, data);
        const local = this.locals.resolve(name);
        const slot = this.rows.inputs.parameters.lookup(syntax.definition(owner.position).position, name.position);
        if (local !== null) this.rows.inputs.add(site, new LocalValue(local), binder);
        else if (slot !== null) {
            const value = this.rows.quoted.value(syntax, syntax.definition(owner.position), slot);
            if (is<ParameterValue>(value)) this.rows.inputs.add(site, value, binder);
        } else if (!this.rows.inputs.hidesConstant(syntax, owner, name)) {
            const value = this.moduleValue(site);
            if (is<ConstantValue>(value)) this.rows.inputs.add(site, value, binder);
        }
    }
    private extent(this: mut<Resolver>, owner: DeclarationId, site: NodeId): void {
        this.rows.inputs.markExtent(site);
        this.candidate(owner, site, null);
    }

    private argumentsOf(this: mut<Resolver>, owner: DeclarationId, list: NodeId, formal: NodeId | null, offset: uint32): void {
        const count = this.syntax.childCount(list);
        if (formal !== null && (count > this.syntax.childCount(formal) + offset || count < requiredOf(this.syntax, formal) + offset)) return;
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
        const finding = unknownName(this.syntax, this.links, this.declared.heads, site, true);
        return finding === null || this.reports.report(move(finding));
    }

    private typeName(this: mut<Resolver>, owner: DeclarationId, site: NodeId, data: Identifier): boolean {
        const name = this.syntax.nameId(site, data);
        const label = this.syntax.spelling(site, data);
        if (this.rows.inputs.computed(site)) {
            const base = this.rows.inputs.source(this.syntax, site);
            this.rows.behind(site, base);
            return true;
        }
        if (site.position < this.patternEnd && label === "_") {
            return this.rows.inputs.wildcard(site) !== null
                || this.reports.report(Finding.plain(issueSIG10, this.syntax.span(site), null));
        }
        const written = pointed(label);
        let target: TypeTarget | null = null;
        if (written !== null) {
            const constants = new ClassConstants(this.syntax, this.links, this.declared);
            const constant = constants.written(site, written);
            if (constant !== null) {
                if (!constants.accessible(owner, constant, site, this.reports)) return !this.reports.stopped();
            } else if (constants.missing(site, written, this.reports)) return !this.reports.stopped();
            else {
                const found = new BehindModule(this.syntax, this.links, this.declared.heads).type(site, written, this.reports);
                if (found === null) return !this.reports.stopped();
                target = found.type;
            }
        } else target = this.typeMeaning(owner, site);
        if (target === null && this.links.broken(name, false)) return true;
        if (target === null) {
            if (this.rows.inputs.pending(site)) this.missing.append(site);
            else if (this.rows.inputs.source(this.syntax, site) === null) return this.unknown(site);
            return true;
        }
        this.rows.inputs.types.exchange(site, target);
        this.lead(site, target, null);
        if (!data.role.same(typeHeadName)) return true;
        return this.application(owner, new Id<Node>(site.position - 1), target);
    }

    // What a name of a type means where it stands. Nothing is reported.
    private typeMeaning(owner: DeclarationId, site: NodeId): TypeTarget | null {
        const name = nameId(this.syntax, site);
        const known = this.rows.inputs.variable(this.syntax, owner, name) ?? this.links.type(this.declared.heads, name);
        if (known !== null || this.links.broken(name, false)) return known;
        if (!this.internal(site)) {
            return ambientType(this.syntax, this.links, this.declared.heads, site);
        }
        const own = this.declared.heads.language(this.syntax, spelling(this.syntax, site));
        return own === null ? null : own.type;
    }

    // Finds the `ast` parameters before the names of the body are looked up.
    private quotedParameters(this: mut<Resolver>, owner: DeclarationId, definition: NodeId, list: Siblings): void {
        if (!takesQuotes(this.syntax, definition)) return;
        for (let slot: uint32 = 0; slot < list.count; slot += 1) {
            const parameter = this.syntax.child(definition, list.first + slot);
            const head = modeName(this.syntax, parameter);
            if (head === null) continue;
            const behind = pointed(spelling(this.syntax, head));
            const type = behind === null ? this.typeMeaning(owner, head)
                : new BehindModule(this.syntax, this.links, this.declared.heads).meaning(head, behind);
            if (is<CoreDeclaration>(type) && type.isQuotedAccess()) this.rows.quoted.mark(definition, parameter);
        }
    }

    // Notes the first name that leads to the source of the language.
    private lead(this: mut<Resolver>, site: NodeId, type: TypeTarget | null, value: ValueBinding | null): void {
        if (this.rows.language === null && this.declared.heads.ofLanguage(this.syntax, type, value)) this.rows.language = site;
    }

    private value(owner: DeclarationId, site: NodeId): ValueBinding | null {
        const name = nameId(this.syntax, site);
        const local = this.locals.resolve(name);
        if (local !== null) return new LocalValue(local);
        const definition = this.syntax.definition(owner.position);
        const slot = this.rows.inputs.parameters.lookup(definition.position, name.position);
        if (slot !== null) return this.rows.quoted.value(this.syntax, definition, slot);
        const binder = this.rows.inputs.staticParameter(this.syntax, owner, name);
        return binder === null ? this.moduleValue(site) : new BinderValue(binder.site);
    }

    // Notes that the declaration needs an answer while the compiler runs.
    private asks(this: mut<Resolver>, owner: DeclarationId, site: NodeId, value: CoreDeclaration): void {
        if (!value.isComptimeOperation() && !value.isCodeOperation()) return;
        this.rows.required.insert(owner.position, 0, 0);
        if (!value.isCodeOperation()) return;
        this.rows.makes = true;
        if (this.rows.language === null) this.rows.language = site;
    }

    private constructorInputs(this: mut<Resolver>, owner: DeclarationId, site: NodeId, value: ValueBinding | null): void {
        const application = new Id<Node>(site.position - 1);
        if (is<ClassValue>(value)) {
            const list = typeParameters(this.syntax, this.syntax.definition(value.owner.position));
            if (list !== null) this.argumentsOf(owner, application, list, 1);
        } else if (is<BinderValue>(value)) this.argumentsOf(owner, application, null, 1);
        else if (is<CoreDeclaration>(value) && value.isIndex() && this.syntax.childCount(application) === 2) {
            const size = this.syntax.child(application, 1);
            this.extent(owner, size);
        }
    }

    // In a text of `code` a type parameter stands for a closed type, which can be a class.
    private constructing(owner: DeclarationId, site: NodeId): ValueBinding | null {
        const value = this.value(owner, site);
        if (!this.syntax.computed(site) || is<LocalValue | ParameterValue>(value)) return value;
        const binder = this.rows.inputs.variable(this.syntax, owner, nameId(this.syntax, site));
        return binder === null ? value : new BinderValue(binder.declaration.site);
    }

    private identifier(this: mut<Resolver>, owner: DeclarationId, site: NodeId, data: Identifier): boolean {
        const role = data.role;
        if (role.same(operatorBaseName)) return this.operator(owner, site);
        if (role.same(decoratorNameRole)) return this.decorator(owner, site);
        if (role.same(typeNameRole) || role.same(typeHeadName)) return this.typeName(owner, site, data);
        if (!role.same(valueNameRole) && !role.same(constructorNameRole)) return true;
        const constructing = role.same(constructorNameRole);
        const written = constructing ? pointed(this.syntax.spelling(site, data)) : null;
        const value = written !== null
            ? new BehindModule(this.syntax, this.links, this.declared.heads).constructed(site, written, this.rows, this.reports)
            : constructing ? this.constructing(owner, site) : this.value(owner, site);
        if (this.reports.stopped()) return false;
        this.rows.values.exchange(site, value);
        this.lead(site, null, value);
        if (is<CoreDeclaration>(value)) this.asks(owner, site, value);
        if (constructing) this.constructorInputs(owner, site, value);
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
            if (is<StaticAtom>(form) && form.same(openExtent)) continue;
            this.extent(owner, size);
            if (!data.construction || is<StaticAtom | NegativeArgument>(form) || (is<Identifier>(form) && form.role.same(typeNameRole))) continue;
            this.rows.inputs.expression(this.syntax, size);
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
        // The defaults of the inputs already see the inputs.
        const pending = this.pendingArrow;
        if (pending !== null) {
            if (!this.locals.enter(syntax, this.rows.inputs, new Region(owner, pending), pending, this.reports)) return false;
            this.arrows.append(pending);
            this.pendingArrow = null;
        }
        const data = syntax.production(site);
        if (is<Parts>(data) && this.declared.rows.at(owner).name.same(site)) this.locals.pattern(syntax, site);
        if (!is<Block>(data) && !is<ForLoop>(data) && !is<ForEach>(data)) return true;
        if (this.arrows.count() !== 0) {
            const last = this.arrows.at(this.arrows.count() - 1);
            const arrow = syntax.production(last);
            if (is<Arrow>(arrow) && arrow.body.of(last).same(site)) scope = last;
        }
        const handler = this.pendingCatch;
        if (handler !== null) {
            if (!this.locals.enter(syntax, this.rows.inputs, new Region(owner, handler), handler, this.reports)) return false;
            this.pendingCatch = null;
            scope = handler;
        }
        return this.locals.enter(syntax, this.rows.inputs, new Region(owner, scope), site, this.reports);
    }

    private parameterNames(this: mut<Resolver>, owner: DeclarationId, site: NodeId): boolean {
        const syntax: borrow<Syntax> = this.syntax;
        const list = parameters(syntax, site);
        if (list === null) return true;
        for (let slot: uint32 = 0; slot < list.count; slot += 1) {
            const name = syntax.child(syntax.child(site, list.first + slot), 0);
            if (hasParts(syntax, name)) continue;
            const prior = this.rows.inputs.parameters.insert(site.position, nameId(syntax, name).position, slot);
            if (prior === null || is<Arrow>(syntax.production(site))) continue;
            const first = syntax.child(syntax.child(site, list.first + prior), 0);
            if (!this.reports.report(Finding.plain(issueBIND01, syntax.span(name), syntax.span(first)))) return false;
        }
        const data = syntax.production(site);
        this.quotedParameters(owner, site, list);
        if (!is<Routine>(data) && !is<Constructor>(data) && !is<ComputedFunction>(data)) return true;
        return this.locals.enter(this.syntax, this.rows.inputs, new Region(owner, site), site, this.reports);
    }

    private parameter(this: mut<Resolver>, owner: DeclarationId, name: NodeId): boolean {
        const syntax: borrow<Syntax> = this.syntax;
        if (hasParts(syntax, name)) return true;
        const binder = this.rows.inputs.ownStatic(syntax, owner, nameId(syntax, name));
        if (binder === null) return true;
        return this.reports.report(Finding.plain(issueBIND01, syntax.span(name), syntax.span(syntax.child(binder, 0))));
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
        if (namesFields(data) && !distinctFields(this.syntax, site, this.reports)) return false;
        if (is<Literal>(data) && data.same(literalThis)) return this.receiver(owner, site);
        if (is<Arrow>(data)) this.markArrow(site, data);
        else if (is<Member>(data)) return this.member(owner, site, data);
        else if (is<Handler>(data)) this.pendingCatch = site;
        else if (is<Call>(data)) this.markCall(owner, site, data);
        else if (is<CaseTest>(data) && !data.shape) {
            this.patternCall = site;
            this.patternEnd = this.syntax.subtreeEnd(site);
        } else if (is<TypeApplication>(data)) this.wildcards(site, data.inputs);
        else if (is<TypeParameter>(data)) {
            // A default stands where an argument for the parameter can stand.
            if (data.defaultType !== null) this.candidate(owner, data.defaultType.of(site), site);
            return true;
        }
        else if (is<ArrayType>(data)) this.array(owner, site, data);
        else if (is<TypeSequence>(data)) {
            if (data.role.same(sequenceTypeArguments)) this.typeArguments(owner, site);
        } else if (is<Parameter>(data) && (data.role.same(ordinaryParameter) || data.role.same(restParameter))) {
            return this.parameter(owner, data.name.of(site));
        }
        return this.parameterNames(owner, site);
    }

    // The source of the language comes last, and only if a name of the program leads there.
    run(this: mut<Resolver>): boolean {
        const language = this.syntax.language();
        const count = this.syntax.count();
        const end = language === null ? count : this.syntax.file(language).start;
        this.rows.language = this.links.language;
        if (!this.nodes(0, end)) return false;
        const place = this.rows.language;
        if (place !== null) {
            this.reports.standIn(this.syntax.span(place));
            // The embedded declarations are valid. The walk still observes the same stopping rule as a user file.
            if (!this.nodes(end, count)) return false;
        }
        return this.unknowns();
    }

    // The nodes and the definitions of a text of `code`, from these on.
    late(this: mut<Resolver>, node: uint32, definition: uint32): boolean {
        this.next = definition;
        const end = this.syntax.count();
        return this.nodes(node, end) && this.unknowns();
    }

    private unknowns(this: mut<Resolver>): boolean {
        for (let index: uint32 = 0; index < this.missing.count(); index += 1) {
            const site = this.missing.at(index);
            if (this.rows.inputs.staticInput(this.syntax, site) === null && !this.unknown(site)) return false;
        }
        return true;
    }

    private nodes(this: mut<Resolver>, start: uint32, end: uint32): boolean {
        const first = this.rows.inputs.required.count();
        let owner: DeclarationId | null = null;
        for (let position = start; position < end; position += 1) {
            const site = new Id<Node>(position);
            while (owner !== null && this.syntax.definitionEnd(owner.position) <= position) {
                owner = this.declared.rows.at(owner).parent;
            }
            if (this.next < this.syntax.definitionCount() && this.syntax.definition(this.next).same(site)) {
                const declaration = new Id<Declaration>(this.next);
                const list = typeNames(this.syntax, site);
                if (list !== null && !this.rows.inputs.declare(this.syntax, declaration, list, this.reports)) return false;
                // What stands in a pattern of a module belongs to the whole.
                if (this.syntax.patternOf(site) === null) owner = declaration;
                this.rows.decorators.append(null);
                this.next += 1;
            }
            this.rows.owners.append(owner);
            this.rows.inputs.types.append(null);
            this.rows.values.append(null);
            if (owner !== null && !this.visit(owner, site)) return false;
        }
        this.rows.dependencies(this.syntax, first);
        return true;
    }
}
