import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { issueBIND01, issueBIND04, issueSIG10 } from "../../diagnostics/codes.js";
import { chargeBinding } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import {
    is,
    move,
    type borrow,
    type ImplicitlyCopyable,
    type origins,
    type mut,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { Siblings } from "../../syntax/nodes/children.js";
import { ComputedFunction, Constructor, Parameter, Routine, TypeAlias } from "../../syntax/nodes/declaration.js";
import {
    ordinaryParameter,
    restParameter,
    routineMethod,
    sequenceTypeArguments,
} from "../../syntax/tokens/declaration-roles.js";
import { unaryGroupedExpression } from "../../syntax/tokens/operation-roles.js";
import { Arrow, Call, Member, Unary } from "../../syntax/nodes/expression.js";
import {
    constructorNameRole,
    decoratorNameRole,
    literalThis,
    operatorBaseName,
    typeHeadName,
    openExtent,
    StaticAtom,
    typeNameRole,
    valueNameRole,
    type Literal,
} from "../../syntax/tokens/leaves.js";
import type { Node, NodeId, NodeList } from "../../syntax/nodes/node.js";
import { SlashLiteral } from "../../syntax/nodes/pattern.js";
import { Parts } from "../../syntax/nodes/parts.js";
import { Identifier, TextLiteral } from "../../syntax/nodes/production.js";
import { Block, CaseTest, ForEach, ForLoop, Handler } from "../../syntax/nodes/statement.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import {
    ArrayType,
    Inferred,
    ConditionalType,
    NegativeArgument,
    GroupedType,
    TypeApplication,
    TypeParameter,
    TypeSequence,
} from "../../syntax/nodes/type-syntax.js";
import { unknownName } from "../modules/ambient-names.js";
import type { CoreDeclaration } from "../declarations/core.js";
import { nameId, spelling, type Declaration, type DeclarationId, pointed } from "../declarations/declaration.js";
import { hasParts } from "../declarations/destructuring.js";
import { distinctFields, namesFields } from "../declarations/fields.js";
import { boundCount } from "../bindings/arguments.js";
import { moduleReceiver, parameters, typeNames, typeParameters } from "../bindings/inputs.js";
import type { Links } from "../modules/links.js";
import { TypeScopes } from "../bindings/heads.js";
import { Region } from "../bindings/locals.js";
import type { Declarations } from "../bindings/members.js";
import { ClassConstants } from "./class-constants.js";
import { BehindModule } from "../modules/namespaces.js";
import { VisibleNames, ungroup, variableName, type Resolution } from "../modules/resolution.js";
import { modeName, takesQuotes } from "../bindings/quoted.js";
import {
    BinderValue,
    TypeBinder,
    ClassValue,
    ConstantValue,
    DeclaredType,
    Family,
    LocalValue,
    ParameterValue,
    type TypeTarget,
    type ValueBinding,
} from "../declarations/symbol.js";

// A type argument can be a value. A callable candidate retains the whole
// application so its nested names keep their own formal roles.
class DeferredName implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly family: Family | null;

    constructor(site: NodeId, family: Family | null) {
        this.site = site;
        this.family = family;
    }
}

// The cursor visits each node once in preorder. Only the resolution tables
// outlive this walk. A later pass cannot mutate a scope or observe the cursor.
export class Resolver {
    private names: origins<
        VisibleNames,
        { syntax: syntax; links: links; declared: declared; rows: rows; reports: reports }
    >;
    private scopes: TypeScopes;
    private arrows: NodeList;
    private deferred: List<DeferredName>;
    private checkInputs: NodeList;
    private predicate: NodeId | null;
    private next: uint32;
    private pendingArrow: NodeId | null;
    private inlineCall: NodeId | null;
    private pendingCatch: NodeId | null;
    private pendingCall: NodeId | null;
    private patternCall: NodeId | null;
    private patternEnd: uint32;

    constructor(
        syntax: Syntax,
        declared: mut<Declarations>,
        links: Links,
        rows: mut<Resolution>,
        reports: mut<Reports>,
    ) {
        this.predicate = null;
        this.names = new VisibleNames(syntax, declared, links, rows, reports);
        this.scopes = new TypeScopes();
        this.arrows = new IdList<Node>();
        this.deferred = createList<DeferredName>();
        this.checkInputs = new IdList<Node>();
        this.next = 0;
        this.pendingArrow = null;
        this.inlineCall = null;
        this.pendingCatch = null;
        this.pendingCall = null;
        this.patternCall = null;
        this.patternEnd = 0;
    }

    private member(this: mut<Resolver>, owner: DeclarationId, site: NodeId, data: Member): boolean {
        const base = data.receiver.of(site);
        const space = this.names.spaceOf(owner, base);
        if (space === null) {
            return this.classMember(owner, site, base, data.name.of(site));
        }
        const value = new BehindModule(this.names.syntax, this.names.links, this.names.declared.heads).value(
            site,
            space,
            data.name.of(site),
            this.names.rows,
            this.names.reports,
        );
        if (is<CoreDeclaration>(value)) {
            this.names.asks(owner, site, value);
        }
        return !this.names.reports.stopped();
    }

    // `Math` or `n.Math` before a point.
    private classOf(owner: DeclarationId, node: NodeId): ClassValue | null {
        const data = this.names.syntax.production(node);
        const space = is<Member>(data) ? this.names.spaceOf(owner, data.receiver.of(node)) : null;
        const value =
            is<Member>(data) && space !== null
                ? new BehindModule(this.names.syntax, this.names.links, this.names.declared.heads).passed(
                      space,
                      spelling(this.names.syntax, data.name.of(node)),
                  )
                : variableName(this.names.syntax, node)
                  ? this.names.value(owner, node)
                  : null;
        return is<ClassValue>(value) ? value : null;
    }

    // `Math.PI` is one name. Every other member of a class waits for the types.
    private classMember(this: mut<Resolver>, owner: DeclarationId, site: NodeId, base: NodeId, name: NodeId): boolean {
        const head = this.classOf(owner, base);
        if (head === null) {
            this.names.receiverFamily(owner, site, name);
            return true;
        }
        const constants = new ClassConstants(this.names.syntax, this.names.links, this.names.declared);
        const value = constants.named(head.owner, spelling(this.names.syntax, name));
        if (value === null) {
            return true;
        }
        this.names.rows.behind(site, constants.accessible(owner, value, name, this.names.reports) ? value : null);
        return !this.names.reports.stopped();
    }

    private candidate(this: mut<Resolver>, owner: DeclarationId, site: NodeId, binder: NodeId | null): void {
        const syntax: borrow<Syntax> = this.names.syntax;
        const data = syntax.production(site);
        if (is<TypeApplication>(data) && binder !== null) {
            this.names.rows.inputs.application(site, binder);
            return;
        }
        if (is<Member>(data)) {
            this.names.rows.inputs.expression(syntax, site);
        }
        if (!is<Identifier>(data) || !data.role.same(typeNameRole) || this.names.rows.inputs.wildcard(site) !== null) {
            return;
        }
        if (binder !== null && boundCount(syntax, binder) !== 1) {
            return;
        }
        const written = pointed(syntax.spelling(site, data));
        if (written !== null) {
            new ClassConstants(syntax, this.names.links, this.names.declared).input(
                this.names.rows.inputs,
                this.names.locals,
                written,
                site,
                binder,
            );
            return;
        }
        const name = syntax.nameId(site, data);
        const local = this.names.locals.resolve(name);
        const slot = this.names.rows.inputs.parameters.lookup(
            syntax.definition(owner.position).position,
            name.position,
        );
        if (local !== null) {
            this.names.rows.inputs.add(site, new LocalValue(local), binder);
        } else if (slot !== null) {
            const value = this.names.rows.quoted.value(syntax, syntax.definition(owner.position), slot);
            if (is<ParameterValue>(value)) {
                this.names.rows.inputs.add(site, value, binder);
            }
        } else if (!this.names.rows.inputs.hidesConstant(syntax, owner, name)) {
            const value = this.names.moduleValue(site);
            if (is<ConstantValue>(value)) {
                this.names.rows.inputs.add(site, value, binder);
            }
        }
    }
    private extent(this: mut<Resolver>, owner: DeclarationId, site: NodeId): void {
        this.names.rows.inputs.markExtent(site);
        this.candidate(owner, site, null);
    }

    private argumentsOf(
        this: mut<Resolver>,
        owner: DeclarationId,
        list: NodeId,
        formal: NodeId | null,
        offset: uint32,
    ): void {
        const count = this.names.syntax.childCount(list);
        if (formal !== null && count > this.names.syntax.childCount(formal) + offset) {
            return;
        }
        for (let index = offset; index < count; index += 1) {
            const binder = formal === null ? null : this.names.syntax.child(formal, index - offset);
            const site = this.names.syntax.child(list, index);
            this.candidate(owner, site, binder);
        }
    }

    private origin(this: mut<Resolver>, site: NodeId, start: NodeId): boolean {
        const end = this.names.syntax.subtreeEnd(site);
        if (!this.names.reports.admitWork(chargeBinding, end - start.position, this.names.syntax.span(site))) {
            return false;
        }
        for (let term = start.position; term < end; term += 1) {
            this.names.rows.inputs.origins.insert(term, 0, site.position);
        }
        return true;
    }

    private application(this: mut<Resolver>, owner: DeclarationId, site: NodeId, type: TypeTarget): boolean {
        if (!is<TypeApplication>(this.names.syntax.production(site))) {
            return true;
        }
        const count = this.names.syntax.childCount(site);
        if (is<CoreDeclaration>(type)) {
            if (type.isWhere() && count > 1) {
                // The row for the function is allocated only when the cursor reaches its name.
                this.predicate = this.names.syntax.child(site, 1);
                for (let i: uint32 = 2; i < count; i += 1) {
                    const argument = this.names.syntax.child(site, i);
                    this.names.rows.inputs.markCheckInput(argument);
                    const data = this.names.syntax.production(argument);
                    if (is<Identifier>(data) && this.names.syntax.spelling(argument, data) === "_") {
                        this.names.rows.inputs.markHole(argument);
                    } else {
                        this.candidate(owner, argument, null);
                        this.checkInputs.append(argument);
                    }
                }
                return true;
            }
            if ((type.isBorrowAccess() || type.isMutableAccess() || type.isOriginContract()) && count >= 3) {
                const first = this.names.syntax.child(site, 2);
                return this.origin(site, first);
            }
        } else if (is<DeclaredType>(type)) {
            const list = typeParameters(this.names.syntax, type.site);
            if (list !== null) {
                this.argumentsOf(owner, site, list, 1);
            }
        }
        return true;
    }

    // A type binder can head a static member call or a conversion. It is never a
    // stand-alone value. Locals and parameters keep their priority.
    private value(this: mut<Resolver>, owner: DeclarationId, site: NodeId): ValueBinding | null {
        const value = this.names.value(owner, site);
        if (site.position === 0 || is<LocalValue | ParameterValue | BinderValue>(value)) {
            return value;
        }
        let head = site;
        let parent = new Id<Node>(site.position - 1);
        let data = this.names.syntax.production(parent);
        while (
            parent.position > 0 &&
            is<Unary>(data) &&
            data.operator.same(unaryGroupedExpression) &&
            data.operand.of(parent).same(head)
        ) {
            head = parent;
            parent = new Id<Node>(parent.position - 1);
            data = this.names.syntax.production(parent);
        }
        const receiver = is<Member>(data) && data.receiver.of(parent).same(head);
        const call = is<Call>(data) && data.callee.of(parent).same(head);
        if (!call && is<CoreDeclaration>(value) && (value.isTextRead() || value.isBooleanRead())) {
            return null;
        }
        if (!receiver && !call) {
            return value;
        }
        const key = nameId(this.names.syntax, site);
        const binder = this.names.rows.inputs.variable(this.names.syntax, owner, key);
        if (binder !== null) {
            return new BinderValue(binder.declaration.site);
        }
        if (value === null && call) {
            const alias = this.names.typeMeaning(owner, site);
            if (is<DeclaredType>(alias) && is<TypeAlias>(this.names.syntax.production(alias.site))) {
                // A scalar conversion can require the predicate on a known argument
                // before the function is translated for the first time.
                this.names.rows.required.insert(owner.position, 0, 0);
                return new BinderValue(alias.site);
            }
        }
        return value;
    }

    private unknown(this: mut<Resolver>, site: NodeId): boolean {
        if (this.scopes.known(nameId(this.names.syntax, site))) {
            return this.names.reports.report(
                Finding.named(issueBIND04, this.names.syntax.span(site), spelling(this.names.syntax, site), null),
            );
        }
        const finding = unknownName(this.names.syntax, this.names.links, this.names.declared.heads, site, true);
        return finding === null || this.names.reports.report(move(finding));
    }

    private typeName(this: mut<Resolver>, owner: DeclarationId, site: NodeId, data: Identifier): boolean {
        const name = this.names.syntax.nameId(site, data);
        if (this.predicate !== null && this.predicate.same(site)) {
            this.predicate = null;
            const value = this.names.value(owner, site);
            if (value === null) {
                return this.unknown(site);
            }
            this.names.rows.behind(site, value);
            return true;
        }
        if (this.names.rows.pointed.lookup(site.position, 0) !== null) {
            return true;
        }
        const label = this.names.syntax.spelling(site, data);
        if (label === "_" && site.position >= this.patternEnd && this.names.rows.inputs.hole(site)) {
            return true;
        }
        const bound = this.scopes.binding(owner, name, site);
        if (bound !== null) {
            this.names.rows.inputs.types.exchange(site, bound);
            return true;
        }
        if (data.role.same(typeHeadName) && site.position > 0) {
            const use = new Id<Node>(site.position - 1);
            if (
                (this.names.rows.inputs.extent(use) || this.names.rows.inputs.pending(use)) &&
                is<TypeApplication>(this.names.syntax.production(use))
            ) {
                const value = this.names.moduleValue(site);
                if (is<Family>(value)) {
                    const formals = typeParameters(
                        this.names.syntax,
                        this.names.syntax.definition(value.first.position),
                    );
                    this.argumentsOf(owner, use, formals, 1);
                    if (this.names.rows.inputs.extent(use)) {
                        this.names.rows.behind(site, value);
                        this.names.rows.inputs.expression(this.names.syntax, use);
                        return true;
                    }
                    appendRow(this.deferred, new DeferredName(use, value));
                    if (this.names.typeMeaning(owner, site) === null) {
                        return true;
                    }
                }
            }
        }
        if (this.names.rows.inputs.computed(site)) {
            if (this.names.rows.inputs.pending(site)) {
                appendRow(this.deferred, new DeferredName(site, null));
            } else {
                const base = this.names.rows.inputs.source(this.names.syntax, site);
                this.names.rows.behind(site, base);
            }
            return true;
        }
        if (site.position < this.patternEnd && label === "_") {
            return (
                this.names.rows.inputs.wildcard(site) !== null ||
                this.names.reports.report(Finding.plain(issueSIG10, this.names.syntax.span(site), null))
            );
        }
        const written = pointed(label);
        let target: TypeTarget | null = null;
        if (written !== null) {
            const constants = new ClassConstants(this.names.syntax, this.names.links, this.names.declared);
            const constant = constants.written(site, written);
            if (constant !== null) {
                if (!constants.accessible(owner, constant, site, this.names.reports)) {
                    return !this.names.reports.stopped();
                }
            } else if (constants.missing(site, written, this.names.reports)) {
                return !this.names.reports.stopped();
            } else {
                const found = new BehindModule(this.names.syntax, this.names.links, this.names.declared.heads).type(
                    site,
                    written,
                    this.names.reports,
                );
                if (found === null) {
                    return !this.names.reports.stopped();
                }
                target = found.type;
            }
        } else {
            target = this.names.typeMeaning(owner, site);
        }
        if (target === null && this.names.links.broken(name, false)) {
            return true;
        }
        if (target === null) {
            if (this.names.rows.inputs.pending(site)) {
                appendRow(this.deferred, new DeferredName(site, null));
            } else if (this.names.rows.inputs.source(this.names.syntax, site) === null) {
                return this.unknown(site);
            }
            return true;
        }
        this.names.rows.inputs.types.exchange(site, target);
        if (is<CoreDeclaration>(target) && target.isQuotedAccess()) {
            this.names.quote(site);
        }
        if (!data.role.same(typeHeadName)) {
            return true;
        }
        return this.application(owner, new Id<Node>(site.position - 1), target);
    }

    // Finds the `ast` parameters before the names of the body are looked up.
    private quotedParameters(this: mut<Resolver>, owner: DeclarationId, definition: NodeId, list: Siblings): void {
        if (!takesQuotes(this.names.syntax, definition)) {
            return;
        }
        for (let slot: uint32 = 0; slot < list.count; slot += 1) {
            const parameter = this.names.syntax.child(definition, list.first + slot);
            const head = modeName(this.names.syntax, parameter);
            if (head === null) {
                continue;
            }
            const behind = pointed(spelling(this.names.syntax, head));
            const type =
                behind === null
                    ? this.names.typeMeaning(owner, head)
                    : new BehindModule(this.names.syntax, this.names.links, this.names.declared.heads).meaning(
                          head,
                          behind,
                      );
            if (is<CoreDeclaration>(type) && type.isQuotedAccess()) {
                this.names.rows.quoted.mark(definition, parameter);
            }
        }
    }

    private constructorInputs(
        this: mut<Resolver>,
        owner: DeclarationId,
        site: NodeId,
        value: ValueBinding | null,
    ): void {
        const application = new Id<Node>(site.position - 1);
        if (is<ClassValue>(value)) {
            const list = typeParameters(this.names.syntax, this.names.syntax.definition(value.owner.position));
            if (list !== null) {
                this.argumentsOf(owner, application, list, 1);
            }
        } else if (is<BinderValue>(value)) {
            this.argumentsOf(owner, application, null, 1);
        }
    }

    private identifier(this: mut<Resolver>, owner: DeclarationId, site: NodeId, data: Identifier): boolean {
        const role = data.role;
        if (role.same(operatorBaseName)) {
            return this.names.operator(owner, site);
        }
        if (role.same(decoratorNameRole)) {
            return this.names.decorator(owner, site);
        }
        if (role.same(typeNameRole) || role.same(typeHeadName)) {
            return this.typeName(owner, site, data);
        }
        if (!role.same(valueNameRole) && !role.same(constructorNameRole)) {
            return true;
        }
        const constructing = role.same(constructorNameRole);
        const written = constructing ? pointed(this.names.syntax.spelling(site, data)) : null;
        const value =
            written !== null
                ? new BehindModule(this.names.syntax, this.names.links, this.names.declared.heads).constructed(
                      site,
                      written,
                      this.names.rows,
                      this.names.reports,
                  )
                : constructing
                  ? this.names.constructing(owner, site)
                  : this.value(owner, site);
        if (this.names.reports.stopped()) {
            return false;
        }
        this.names.rows.values.exchange(site, value);
        if (is<CoreDeclaration>(value)) {
            this.names.asks(owner, site, value);
        }
        if (constructing) {
            this.constructorInputs(owner, site, value);
        } else if (this.arrows.count() !== 0) {
            const root = is<LocalValue>(value)
                ? value.site
                : is<ParameterValue>(value)
                  ? this.names.rows.inputs.valueParameter(
                        this.names.syntax,
                        owner,
                        this.names.syntax.nameId(site, data),
                    )
                  : null;
            if (root !== null) {
                return this.names.rows.captures.record(this.names.syntax, this.arrows, site, root, this.names.reports);
            }
        }
        return true;
    }

    private markCall(this: mut<Resolver>, owner: DeclarationId, site: NodeId, call: Call): void {
        const head = ungroup(this.names.syntax, call.callee.of(site));
        const direct = variableName(this.names.syntax, head) || this.names.behindModule(owner, head);
        if (call.typeArguments !== null) {
            const data = this.names.syntax.production(head);
            const receiver = is<Member>(data) ? ungroup(this.names.syntax, data.receiver.of(head)) : null;
            if (
                direct ||
                (receiver !== null &&
                    (variableName(this.names.syntax, receiver) || this.names.behindModule(owner, receiver)))
            ) {
                this.pendingCall = site;
            }
        } else if (direct && call.inputs.count === 1) {
            const argument = ungroup(this.names.syntax, this.names.syntax.child(site, call.inputs.first));
            if (is<Arrow>(this.names.syntax.production(argument))) {
                this.inlineCall = site;
            }
        }
    }

    private typeArguments(this: mut<Resolver>, owner: DeclarationId, site: NodeId): void {
        const call = this.pendingCall;
        this.pendingCall = null;
        if (call !== null) {
            const target = this.names.rows.callTarget(this.names.syntax, call);
            if (is<Family>(target) && target.count() === 1) {
                const binding = this.names.syntax.definition(target.first.position);
                const formals = typeParameters(this.names.syntax, binding);
                this.argumentsOf(owner, site, formals, 0);
                return;
            }
            if (is<BinderValue>(target) && is<TypeAlias>(this.names.syntax.production(target.site))) {
                const formals = typeParameters(this.names.syntax, target.site);
                this.argumentsOf(owner, site, formals, 0);
                return;
            }
            if (is<CoreDeclaration>(target) && target.isPatternOperation()) {
                this.patternCall = call;
                this.patternEnd = this.names.syntax.subtreeEnd(site);
            }
        }
        if (site.position >= this.patternEnd) {
            this.argumentsOf(owner, site, null, 0);
        }
    }

    private array(this: mut<Resolver>, owner: DeclarationId, site: NodeId, data: ArrayType): void {
        this.wildcards(site, new Siblings(0, data.extents.count + 1));
        for (let slot: uint32 = 0; slot < data.extents.count; slot += 1) {
            const size = this.names.syntax.child(site, data.extents.first + slot);
            const form = this.names.syntax.production(size);
            if (is<StaticAtom>(form) && form.same(openExtent)) {
                continue;
            }
            this.extent(owner, size);
            if (
                !data.construction ||
                is<StaticAtom | NegativeArgument | TypeApplication>(form) ||
                (is<Identifier>(form) && form.role.same(typeNameRole))
            ) {
                continue;
            }
            this.names.rows.inputs.expression(this.names.syntax, size);
        }
    }

    private wildcards(this: mut<Resolver>, site: NodeId, inputs: Siblings): void {
        const call = this.patternCall;
        if (call === null || site.position >= this.patternEnd) {
            return;
        }
        for (let slot: uint32 = 0; slot < inputs.count; slot += 1) {
            let argument = this.names.syntax.child(site, inputs.first + slot);
            while (true) {
                const data = this.names.syntax.production(argument);
                if (is<GroupedType>(data)) {
                    argument = data.inner.of(argument);
                } else {
                    if (
                        is<Identifier>(data) &&
                        data.role.same(typeNameRole) &&
                        this.names.syntax.spelling(argument, data) === "_"
                    ) {
                        this.names.rows.inputs.markWildcard(argument, call);
                    }
                    break;
                }
            }
        }
    }

    private markArrow(this: mut<Resolver>, site: NodeId, arrow: Arrow): void {
        const call = this.inlineCall;
        this.inlineCall = null;
        const target = call === null ? null : this.names.rows.callTarget(this.names.syntax, call);
        // An unsafe block executes inline and does not capture its surroundings.
        if (is<CoreDeclaration>(target) && target.isUnsafeOperation() && arrow.parameters.count === 0) {
            return;
        }
        this.pendingArrow = site;
    }

    private enter(this: mut<Resolver>, owner: DeclarationId, site: NodeId): boolean {
        const syntax: borrow<Syntax> = this.names.syntax;
        this.names.locals.leave(site.position);
        while (this.arrows.count() !== 0) {
            const last = this.arrows.at(this.arrows.count() - 1);
            if (syntax.subtreeEnd(last) > site.position) {
                break;
            }
            this.arrows.pop();
        }
        let scope = site;
        // The defaults of the inputs already see the inputs.
        const pending = this.pendingArrow;
        if (pending !== null) {
            if (
                !this.names.locals.enter(
                    syntax,
                    this.names.rows.inputs,
                    new Region(owner, pending),
                    pending,
                    this.names.reports,
                )
            ) {
                return false;
            }
            this.arrows.append(pending);
            this.pendingArrow = null;
        }
        const data = syntax.production(site);
        if (is<Parts>(data) && this.names.declared.rows.at(owner).name.same(site)) {
            this.names.locals.pattern(syntax, site);
        }
        if (!is<Block>(data) && !is<ForLoop>(data) && !is<ForEach>(data)) {
            return true;
        }
        if (this.arrows.count() !== 0) {
            const last = this.arrows.at(this.arrows.count() - 1);
            const arrow = syntax.production(last);
            if (is<Arrow>(arrow) && arrow.body.of(last).same(site)) {
                scope = last;
            }
        }
        const handler = this.pendingCatch;
        if (handler !== null) {
            if (
                !this.names.locals.enter(
                    syntax,
                    this.names.rows.inputs,
                    new Region(owner, handler),
                    handler,
                    this.names.reports,
                )
            ) {
                return false;
            }
            this.pendingCatch = null;
            scope = handler;
        }
        return this.names.locals.enter(
            syntax,
            this.names.rows.inputs,
            new Region(owner, scope),
            site,
            this.names.reports,
        );
    }

    private parameterNames(this: mut<Resolver>, owner: DeclarationId, site: NodeId): boolean {
        const syntax: borrow<Syntax> = this.names.syntax;
        const list = parameters(syntax, site);
        if (list === null) {
            return true;
        }
        for (let slot: uint32 = 0; slot < list.count; slot += 1) {
            const name = syntax.child(syntax.child(site, list.first + slot), 0);
            if (hasParts(syntax, name)) {
                continue;
            }
            const prior = this.names.rows.inputs.parameters.insert(site.position, nameId(syntax, name).position, slot);
            if (prior === null || is<Arrow>(syntax.production(site))) {
                continue;
            }
            const first = syntax.child(syntax.child(site, list.first + prior), 0);
            if (!this.names.reports.report(Finding.plain(issueBIND01, syntax.span(name), syntax.span(first)))) {
                return false;
            }
        }
        const data = syntax.production(site);
        this.quotedParameters(owner, site, list);
        if (!is<Routine>(data) && !is<Constructor>(data) && !is<ComputedFunction>(data)) {
            return true;
        }
        return this.names.locals.enter(
            this.names.syntax,
            this.names.rows.inputs,
            new Region(owner, site),
            site,
            this.names.reports,
        );
    }

    private parameter(this: mut<Resolver>, owner: DeclarationId, name: NodeId): boolean {
        const syntax: borrow<Syntax> = this.names.syntax;
        if (hasParts(syntax, name)) {
            return true;
        }
        const binder = this.names.rows.inputs.ownStatic(syntax, owner, nameId(syntax, name));
        if (binder === null) {
            return true;
        }
        return this.names.reports.report(
            Finding.plain(issueBIND01, syntax.span(name), syntax.span(syntax.child(binder, 0))),
        );
    }

    private receiver(this: mut<Resolver>, owner: DeclarationId, site: NodeId): boolean {
        if (this.arrows.count() === 0) {
            return true;
        }
        const definition = this.names.syntax.definition(owner.position);
        const data = this.names.syntax.production(definition);
        if (is<Routine>(data) && moduleReceiver(this.names.syntax, definition)) {
            const first = this.names.syntax.child(definition, data.parameters.inputs.first);
            return this.names.rows.captures.record(this.names.syntax, this.arrows, site, first, this.names.reports);
        }
        if (!is<Constructor>(data) && !(is<Routine>(data) && data.modifiers.role.same(routineMethod))) {
            return true;
        }
        return this.names.rows.captures.record(this.names.syntax, this.arrows, site, definition, this.names.reports);
    }

    private visit(this: mut<Resolver>, owner: DeclarationId, site: NodeId): boolean {
        if (!this.enter(owner, site)) {
            return false;
        }
        if (this.names.rows.inputs.origins.lookup(site.position, 0) !== null) {
            return true;
        }
        const data = this.names.syntax.production(site);
        if (
            is<TypeApplication | Inferred | Identifier | ConditionalType>(data) &&
            !this.scopes.enter(this.names.syntax, site, this.names.rows.inputs, this.names.reports)
        ) {
            return false;
        }
        if (is<Inferred>(data)) {
            const key = nameId(this.names.syntax, data.name.of(site));
            this.names.rows.inputs.types.exchange(site, this.scopes.binding(owner, key, site));
        }
        if (is<SlashLiteral>(data)) {
            this.names.rows.required.insert(owner.position, 1, 0);
        }
        if (is<Identifier>(data)) {
            return this.identifier(owner, site, data);
        }
        if (namesFields(data) && !distinctFields(this.names.syntax, site, this.names.reports)) {
            return false;
        }
        if (is<Literal>(data) && data.same(literalThis)) {
            return this.receiver(owner, site);
        }
        if (is<Arrow>(data)) {
            this.markArrow(site, data);
        } else if (is<Member>(data)) {
            return this.member(owner, site, data);
        } else if (is<Handler>(data)) {
            this.pendingCatch = site;
        } else if (is<Call>(data)) {
            this.markCall(owner, site, data);
        } else if (is<CaseTest>(data) && !data.shape) {
            this.patternCall = site;
            this.patternEnd = this.names.syntax.subtreeEnd(site);
        } else if (is<TypeApplication>(data)) {
            this.wildcards(site, data.inputs);
        } else if (is<TypeParameter>(data)) {
            // A default stands where an argument for the parameter can stand.
            if (data.defaultType !== null) {
                this.candidate(owner, data.defaultType.of(site), site);
            }
            return true;
        } else if (is<ArrayType>(data)) {
            this.array(owner, site, data);
        } else if (is<TypeSequence>(data)) {
            if (data.role.same(sequenceTypeArguments)) {
                this.typeArguments(owner, site);
            }
        } else if (is<Parameter>(data) && (data.role.same(ordinaryParameter) || data.role.same(restParameter))) {
            return this.parameter(owner, data.name.of(site));
        }
        return this.parameterNames(owner, site);
    }

    // The source of the language comes last, and only if a name of the program leads there.
    run(this: mut<Resolver>): boolean {
        const first = this.names.rows.inputs.required.count();
        const language = this.names.syntax.language();
        const count = this.names.syntax.count();
        const end = language === null ? count : this.names.syntax.file(language).start;
        // An import or re-export can carry ast without requesting its graph.
        // Only a use supplies a home for the embedded signatures.
        if (!this.nodes(0, end) || this.names.rows.missingGraph) {
            return false;
        }
        // All binder domains are now visible, even those written after the check.
        for (let i: uint32 = 0; i < this.checkInputs.count(); i += 1) {
            const argument = this.checkInputs.at(i);
            const syntax: borrow<Syntax> = this.names.syntax;
            const form = syntax.production(argument);
            const head = is<TypeApplication>(form) ? form.head.of(argument) : argument;
            const type = this.names.rows.inputs.types.at(head);
            if (is<TypeBinder>(type) && this.names.rows.inputs.staticBound(syntax, type.declaration.site) !== null) {
                continue;
            }
            if (
                !is<StaticAtom | NegativeArgument | TextLiteral>(form) &&
                !this.names.rows.inputs.computed(argument) &&
                this.names.rows.inputs.source(syntax, argument) === null
            ) {
                this.names.description(argument);
            }
        }
        if (this.names.rows.missingGraph) {
            return false;
        }
        const place = this.names.rows.language;
        if (place !== null) {
            this.names.reports.standIn(this.names.syntax.span(place));
            // The embedded declarations are valid. The walk still observes the same stopping rule as a user file.
            if (!this.nodes(end, count)) {
                return false;
            }
        }
        return this.settle(first);
    }

    // The nodes and the definitions of a text of `code`, from these on.
    late(this: mut<Resolver>, node: uint32, definition: uint32): boolean {
        this.next = definition;
        const end = this.names.syntax.count();
        const first = this.names.rows.inputs.required.count();
        return this.nodes(node, end) && this.settle(first);
    }

    // The head of a later formal's bound now has its lexical identity.
    // Publish the value and the dependency together, before header formation.
    private settle(this: mut<Resolver>, first: uint32): boolean {
        for (let index: uint32 = 0; index < rowCount(this.deferred); index += 1) {
            const candidate: DeferredName = rowAt(this.deferred, index);
            const site = candidate.site;
            const family = candidate.family;
            const name = family === null ? site : this.names.syntax.child(site, 0);
            if (this.names.rows.inputs.staticInput(this.names.syntax, site) !== null) {
                if (family !== null) {
                    this.names.rows.inputs.types.exchange(name, null);
                    this.names.rows.behind(name, family);
                    this.names.rows.inputs.expression(this.names.syntax, site);
                } else if (this.names.rows.inputs.computed(site)) {
                    const base = this.names.rows.inputs.source(this.names.syntax, site);
                    this.names.rows.behind(site, base);
                }
            } else if (this.names.rows.inputs.types.at(name) === null && !this.unknown(name)) {
                return false;
            }
        }
        this.names.rows.dependencies(this.names.syntax, first);
        return true;
    }

    private nodes(this: mut<Resolver>, start: uint32, end: uint32): boolean {
        let owner: DeclarationId | null = null;
        for (let position = start; position < end; position += 1) {
            const site = new Id<Node>(position);
            while (owner !== null && this.names.syntax.definitionEnd(owner.position) <= position) {
                owner = this.names.declared.rows.at(owner).parent;
            }
            if (this.next < this.names.syntax.definitionCount() && this.names.syntax.definition(this.next).same(site)) {
                const declaration = new Id<Declaration>(this.next);
                const list = typeNames(this.names.syntax, site);
                if (
                    list !== null &&
                    !this.names.rows.inputs.declare(this.names.syntax, declaration, list, this.names.reports)
                ) {
                    return false;
                }
                // What stands in a pattern of a module belongs to the whole.
                if (this.names.syntax.patternOf(site) === null) {
                    owner = declaration;
                }
                this.names.rows.decorators.append(null);
                this.next += 1;
            }
            this.names.rows.owners.append(owner);
            this.names.rows.inputs.types.append(null);
            this.names.rows.values.append(null);
            if (owner !== null && !this.visit(owner, site)) {
                return false;
            }
        }
        return true;
    }
}
