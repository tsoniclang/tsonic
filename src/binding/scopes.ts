import { chargeBinding } from "../model/charges.js";
import { issueLINK06, issueOP01, issueSIG08, issueSIG10 } from "../model/codes.js";
import { formArrow, formBlock, formCall, formCatch, formClass, formConstructor, formConstructorName,
    formDecoratorName, formField, formFor, formFunctionType, formGroupedType, formInterface, formMember, formMethod,
    formModuleConstant, formOperatorBase, formOriginMap, formParameter, formStaticMethod, formThis, formTypeAlias,
    formTypeApplication, formTypeArguments, formTypeHead, formTypeName, formValueName } from "../syntax/forms.js";
import { NodeList } from "../model/id-lists.js";
import { coreModule, type CoreDeclaration, type CoreCatalog, typeRole, valueRole } from "../model/core.js";
import { DeclarationId, type NameId, NodeId, ScopeId } from "../model/ids.js";
import { operatorKey, type SlotOperator } from "../model/operators.js";
import { Finding, type Reports } from "../model/issues.js";
import { move, Error, invalidRange, isUint32, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import type { Closure } from "./closure.js";
import { Family, Heads, Links, ValueBinding, type NamedLink, TypeBinding } from "./links.js";
import { Captures, type CaptureUse, LexicalNames } from "./locals.js";

export class StaticInput implements ImplicitlyCopyable {
    readonly binder: NodeId | null;
    constructor(binder: NodeId | null) { this.binder = binder; }
}

export const extentInput = new StaticInput(null);

export class InputSource implements ImplicitlyCopyable {
    readonly local: NodeId | null;
    readonly constant: DeclarationId | null;

    private constructor(local: NodeId | null, constant: DeclarationId | null) {
        this.local = local;
        this.constant = constant;
    }

    static fromLocal(site: NodeId): InputSource { return new InputSource(site, null); }
    static fromConstant(owner: DeclarationId): InputSource { return new InputSource(null, owner); }

    // A runtime parameter shadows outer constants but cannot supply a static term.
    static parameter(): InputSource { return new InputSource(null, null); }
}

const parameterInput = InputSource.parameter();

const absentValue = ValueBinding.absent();

export function sameOperatorFamily(left: Family, right: Family): boolean {
    return left.first.index() === right.first.index();
}

class OperatorGroup implements ImplicitlyCopyable {
    readonly tablePosition: uint32;
    readonly slot: SlotOperator;
    readonly family: Family;

    constructor(tablePosition: uint32, slot: SlotOperator, family: Family) {
        this.tablePosition = tablePosition;
        this.slot = slot;
        this.family = family;
    }
}

class BindingRows {
    names: Uint32Vector;
    fieldSlots: Uint32Vector;
    fields: PairIndex;
    blocks: Uint32Vector;
    owners: Uint32Vector;
    heads: Heads;
    resolutions: Uint32Vector;
    variables: PairIndex;
    inputs: PairIndex;
    inputBinders: PairIndex;
    sources: List<InputSource>;
    members: PairIndex;
    staticMembers: PairIndex;
    decorators: PairIndex;
    operators: PairIndex;
    operatorGroups: List<OperatorGroup>;
    operatorMethods: PairIndex;
    parameters: PairIndex;
    wildcards: PairIndex;
    originTerms: PairIndex;
    captures: Captures;

    constructor(syntax: Syntax, prelude: boolean) {
        this.variables = new PairIndex();
        this.inputs = new PairIndex();
        this.inputBinders = new PairIndex();
        this.sources = createList<InputSource>();
        this.members = new PairIndex();
        this.staticMembers = new PairIndex();
        this.decorators = new PairIndex();
        this.operators = new PairIndex();
        this.operatorGroups = createList<OperatorGroup>();
        this.operatorMethods = new PairIndex();
        this.parameters = new PairIndex();
        this.wildcards = new PairIndex();
        this.originTerms = new PairIndex();
        this.captures = new Captures();
        const count = syntax.definitionCount();
        this.names = new Uint32Vector(count);
        this.fieldSlots = new Uint32Vector(count);
        this.fields = new PairIndex();
        this.blocks = new Uint32Vector(syntax.count());
        this.owners = new Uint32Vector(syntax.count());
        this.heads = new Heads(syntax, prelude);
        this.resolutions = new Uint32Vector(syntax.count());
    }
}

export class Bindings {
    private readonly tree: Syntax;
    private rows: BindingRows;
    private readonly symbols: Links;

    private constructor(syntax: owned<Syntax>, rows: owned<BindingRows>, symbols: owned<Links>) {
        this.tree = move(syntax);
        this.rows = move(rows);
        this.symbols = move(symbols);
    }

    syntax(): borrow<Syntax> { return this.tree; }
    core(): borrow<CoreCatalog> { return this.rows.heads.core; }

    captureCount(arrow: NodeId): uint32 { return this.rows.captures.count(arrow); }

    capture(arrow: NodeId, index: uint32): CaptureUse { return this.rows.captures.at(arrow, index); }

    link(site: NodeId): NamedLink | null { return this.symbols.link(site); }
    broken(name: NameId, external: boolean): boolean { return this.symbols.broken(name, external); }
    missingValue(node: NodeId, reports: mut<Reports>): null {
        const syntax = this.syntax();
        const key = syntax.nameId(node);
        if (this.broken(key, false)) return null;
        const imported = this.symbols.importedType(key);
        reports.report(imported === null ? Finding.missingValue(syntax.span(node), syntax.spelling(node))
            : Finding.link(issueLINK06, syntax.span(node), syntax.spelling(node), syntax.span(imported)));
        return null;
    }

    family(name: NameId): Family | null {
        const value = this.symbols.value(this.rows.heads, name, false);
        return value === null ? null : value.family;
    }

    overload(family: Family, position: uint32): DeclarationId {
        return this.rows.heads.overload(family, position);
    }

    exportedValue(name: NameId): Family | null {
        const value = this.symbols.value(this.rows.heads, name, true);
        return value === null ? null : value.family;
    }

    moduleScope(id: DeclarationId): ScopeId {
        return new ScopeId(this.tree.fileOf(this.definition(id)).position);
    }

    scopeCount(): uint32 { return this.rows.owners.count() + this.tree.fileCount(); }
    count(): uint32 { return this.tree.definitionCount(); }

    declarationAt(position: uint32): DeclarationId {
        if (!isUint32(position) || position >= this.count()) invalidRange("Invalid declaration");
        return new DeclarationId(position);
    }

    definition(id: DeclarationId): NodeId { return this.tree.definition(id.index()); }
    nameNode(id: DeclarationId): NodeId { return new NodeId(this.rows.names.at(id.index())); }

    extent(id: DeclarationId): uint32 { return this.tree.definitionEnd(id.index()); }

    parent(id: DeclarationId): DeclarationId | null {
        const position = this.tree.containingDeclaration(id.index());
        return position === null ? null : this.declarationAt(position);
    }

    fieldCount(owner: DeclarationId): uint32 {
        if (!this.tree.kind(this.definition(owner)).same(formClass)) throw new Error("Expected a class layout");
        return this.rows.fieldSlots.at(owner.index());
    }

    fieldAt(owner: DeclarationId, slot: uint32): DeclarationId {
        if (!isUint32(slot) || slot >= this.fieldCount(owner)) invalidRange("Invalid field position");
        const position = this.rows.fields.lookup(owner.index(), slot);
        if (position === null) throw new Error("Missing field");
        return new DeclarationId(position);
    }

    fieldPosition(owner: DeclarationId, field: DeclarationId): uint32 {
        if (!this.tree.kind(this.definition(field)).same(formField) || !this.tree.belongsTo(field.index(), owner.index())) {
            throw new Error("Field outside receiver class");
        }
        return this.rows.fieldSlots.at(field.index());
    }

    initializer(owner: DeclarationId): DeclarationId | null {
        const member = this.rows.members.lookup(owner.index(), 0);
        return member === null ? null : this.declarationAt(member);
    }

    instanceMember(owner: DeclarationId, site: NodeId): DeclarationId | null {
        return this.lookupMember(owner, site, this.rows.members);
    }

    staticMember(owner: DeclarationId, site: NodeId): DeclarationId | null {
        return this.lookupMember(owner, site, this.rows.staticMembers);
    }

    private lookupMember(owner: DeclarationId, site: NodeId, members: PairIndex): DeclarationId | null {
        const syntax = this.syntax();
        const destination = syntax.fileOf(this.definition(owner));
        const name = syntax.fileOf(site).position === destination.position
            ? syntax.nameId(site) : destination.findName(syntax.spelling(site));
        if (name === null) return null;
        const member = members.lookup(owner.index(), name.index() + 1);
        return member === null ? null : this.declarationAt(member);
    }

    blockScope(id: DeclarationId): ScopeId {
        return this.scopeOf(this.tree.body(this.definition(id)));
    }

    scopeOf(block: NodeId): ScopeId {
        const kind = this.tree.kind(block);
        if (!kind.same(formBlock) && !kind.same(formFor)) throw new Error("Expected lexical scope");
        return new ScopeId(this.rows.resolutions.at(block.index()));
    }

    ownerOf(scope: ScopeId): DeclarationId | null {
        if (scope.index() < this.tree.fileCount()) return null;
        return this.declarationAt(this.rows.owners.at(scope.index() - this.tree.fileCount()));
    }

    blockNode(scope: ScopeId): NodeId {
        if (scope.index() < this.tree.fileCount()) throw new Error("Module scope has no block");
        return new NodeId(this.rows.blocks.at(scope.index() - this.tree.fileCount()));
    }

    wildcardOwner(site: NodeId): NodeId | null {
        const owner = this.rows.wildcards.lookup(site.index(), 0);
        return owner === null ? null : new NodeId(owner);
    }

    variable(owner: uint32, name: NameId): uint32 | null {
        const syntax = this.syntax();
        const local = this.rows.variables.lookup(owner, name.index());
        if (local !== null) return local;
        const parent = syntax.containingDeclaration(owner);
        if (parent === null || syntax.kind(syntax.definition(owner)).same(formStaticMethod)) return null;
        return this.rows.variables.lookup(parent, name.index());
    }

    private staticParameter(owner: DeclarationId, name: NameId): TypeBinding | null {
        const code = this.variable(owner.index(), name);
        if (code === null) return null;
        const variable = this.rows.heads.sourceType(code);
        return this.staticBound(variable.site) === null ? null : variable;
    }

    staticBound(binder: NodeId): NodeId | null {
        const syntax = this.syntax();
        if (syntax.childCount(binder) !== 2) return null;
        const bound = syntax.child(binder, 1);
        const binding = this.coreType(syntax.constraintHead(bound));
        return binding !== null && binding.isComptimeOperation() ? bound : null;
    }

    valueParameter(owner: DeclarationId, name: NameId): NodeId | null {
        const slot = this.signaturePosition(owner, name);
        if (slot !== null) return this.tree.parameter(this.definition(owner), slot);
        const input = this.staticParameter(owner, name);
        return input !== null && input.owner.index() === owner.index() ? input.site : null;
    }

    hasInputCandidates(): boolean { return this.rows.inputs.count() !== 0 && this.rows.inputBinders.count() !== 0; }

    extentArgument(site: NodeId): boolean { return this.rows.inputBinders.lookup(site.index(), 1) !== null; }

    staticInput(site: NodeId): StaticInput | null {
        if (this.extentArgument(site)) return this.rows.inputs.lookup(site.index(), 0) === null ? null : extentInput;
        const target = this.rows.inputBinders.lookup(site.index(), 0);
        if (target === null) return null;
        const binder = new NodeId(target);
        return this.staticBound(binder) === null ? null : new StaticInput(binder);
    }

    inputSource(site: NodeId): InputSource | null {
        const index = this.rows.inputs.lookup(site.index(), 0);
        if (index === null) return null;
        if (this.rows.inputBinders.lookup(site.index(), 0) !== null && this.staticInput(site) === null) return null;
        return rowAt(this.rows.sources, index);
    }

    originTerm(site: NodeId): boolean {
        return this.rows.originTerms.lookup(site.index(), 0) !== null;
    }

    originParameter(signature: NodeId, name: NodeId): uint32 | null {
        return this.rows.parameters.lookup(signature.index(), this.tree.nameId(name).index());
    }

    private typeCode(site: NodeId): uint32 {
        const form = this.tree.kind(site);
        if (!form.same(formTypeHead) && !form.same(formTypeName)) throw new Error("Not a type occurrence");
        return this.rows.resolutions.at(site.index());
    }

    hasType(site: NodeId): boolean { return this.typeCode(site) !== 0; }

    sourceType(site: NodeId): TypeBinding | null {
        return this.rows.heads.sourceAt(this.typeCode(site));
    }

    coreType(site: NodeId): CoreDeclaration | null {
        return this.rows.heads.coreType(this.typeCode(site));
    }

    linkSource(link: NamedLink): TypeBinding | null {
        return this.rows.heads.sourceAt(link.type);
    }

    linkCore(link: NamedLink): CoreDeclaration | null {
        return this.rows.heads.coreType(link.type);
    }

    operatorMethod(id: DeclarationId): OperatorGroup | null {
        const group = this.rows.operatorMethods.lookup(id.index(), 0);
        return group === null ? null : rowAt(this.rows.operatorGroups, group);
    }

    operatorFamily(owner: DeclarationId, operator: SlotOperator): Family | null {
        const group = this.rows.operators.lookup(owner.index(), operator.position());
        return group === null ? null : rowAt(this.rows.operatorGroups, group).family;
    }

    hasOperator(owner: DeclarationId, group: OperatorGroup): boolean {
        const family = this.operatorFamily(owner, group.slot);
        return family !== null && sameOperatorFamily(family, group.family);
    }

    hasReferenceDecorator(id: DeclarationId): boolean {
        const binding = this.decorator(id);
        return binding !== null && binding.isReferenceDecorator();
    }

    hasDropDecorator(id: DeclarationId): boolean {
        const binding = this.decorator(id);
        return binding !== null && binding.isDropDecorator();
    }

    hasFinishDecorator(id: DeclarationId): boolean {
        const binding = this.decorator(id);
        return binding !== null && binding.isFinishDecorator();
    }

    decorator(id: DeclarationId): CoreDeclaration | null {
        const position = this.rows.decorators.lookup(id.index(), 0);
        if (position === null) return null;
        const value = this.core().at(position);
        if (value.isReferenceDecorator() || value.isDropDecorator() || value.isFinishDecorator()) return value;
        throw new Error("Invalid decorator binding");
    }

    parameterPosition(scope: ScopeId, name: NameId): uint32 | null {
        const id = this.ownerOf(scope);
        return id === null ? null : this.signaturePosition(id, name);
    }

    signaturePosition(id: DeclarationId, name: NameId): uint32 | null {
        return this.rows.parameters.lookup(this.definition(id).index(), name.index());
    }

    callTarget(owner: DeclarationId, call: NodeId): ValueBinding | null {
        const syntax = this.syntax();
        const name = syntax.ungroup(syntax.child(call, 0));
        return syntax.kind(name).same(formValueName) ? this.expressionValue(owner, name) : null;
    }

    finFactory(owner: DeclarationId, call: NodeId): CoreDeclaration | null {
        const syntax = this.syntax();
        const member = syntax.ungroup(syntax.child(call, 0));
        if (!syntax.kind(member).same(formMember) || syntax.spelling(syntax.child(member, 1)) !== "from") return null;
        const base = syntax.ungroup(syntax.child(member, 0));
        if (!syntax.kind(base).same(formValueName)) return null;
        const value = this.coreValue(this.expressionValue(owner, base));
        return value !== null && value.isCollection() && value.name === "Fin" ? value : null;
    }

    expressionValue(owner: DeclarationId, node: NodeId): ValueBinding | null {
        const syntax = this.syntax();
        const definition = this.definition(owner);
        if (!syntax.kind(definition).same(formModuleConstant)) return this.value(this.blockScope(owner), node);
        if ((!syntax.kind(node).same(formValueName) && !syntax.kind(node).same(formConstructorName))
            || node.index() < syntax.constantValue(definition).index() || node.index() >= this.extent(owner)) {
            throw new Error("Expected value in this initializer");
        }
        const row = this.rows.resolutions.at(node.index());
        return row === 0 ? this.moduleValue(node) : ValueBinding.localValue(new NodeId(row - 1));
    }

    value(scope: ScopeId, node: NodeId): ValueBinding | null {
        const syntax = this.syntax();
        const owner = this.ownerOf(scope);
        if (owner === null || (!syntax.kind(node).same(formValueName) && !syntax.kind(node).same(formConstructorName))
            || node.index() <= this.blockNode(scope).index() || node.index() >= syntax.subtreeEnd(this.blockNode(scope))) {
            throw new Error("Expected value in this module");
        }
        const row = this.rows.resolutions.at(node.index());
        if (row !== 0) return ValueBinding.localValue(new NodeId(row - 1));
        const name = syntax.nameId(node);
        const position = this.parameterPosition(scope, name);
        if (position !== null) return ValueBinding.parameter(position);
        const parameter = this.staticParameter(owner, name);
        return parameter === null ? this.moduleValue(node) : ValueBinding.staticParameter(parameter.site);
    }

    coreValue(binding: ValueBinding | null): CoreDeclaration | null {
        const position = binding === null ? null : binding.corePosition();
        if (position === null) return null;
        const value = valueRole(this.core().at(position));
        if (value === null) throw new Error("Type-only standard declaration");
        return value;
    }

    moduleValue(node: NodeId): ValueBinding | null {
        const syntax = this.syntax();
        const name = syntax.nameId(node);
        const value = this.symbols.value(this.rows.heads, name, false);
        if (value !== null) return value;
        if (this.broken(name, false) || this.symbols.importedType(name) !== null) return null;
        const text = syntax.spelling(node);
        if (text === "undefined") return absentValue;
        const core = this.core().prelude ? this.core().lookup(coreModule, text) : null;
        const role = valueRole(core);
        return role === null ? null : ValueBinding.standard(role);
    }

    exported(id: DeclarationId): boolean {
        return this.tree.isExported(this.definition(id));
    }

    static resolve(syntax: owned<Syntax>, rows: owned<BindingRows>, symbols: owned<Links>, reports: mut<Reports>): Bindings | null {
        let owner = new Bindings(move(syntax), move(rows), move(symbols));
        return owner.resolveNames(reports) ? move(owner) : null;
    }

    private bindOperator(this: mut<Bindings>, method: DeclarationId,
        base: NodeId, reports: mut<Reports>): boolean {
        const binding = this.moduleValue(base);
        const name = this.nameNode(method);
        const owner = this.parent(method);
        if (owner === null) throw new Error("Operator outside a class");
        if (binding === null) {
            this.missingValue(base, reports);
            return !reports.stopped();
        }
        const table = this.coreValue(binding);
        if (table === null || !table.isOperatorTable()) {
            const first = binding.firstSource();
            const original = first === null ? null : this.nameNode(first);
            return reports.report(Finding.operator(issueOP01, this.tree.span(base), original === null ? null : this.tree.span(original)));
        }
        const slot = operatorKey(this.tree.spelling(name));
        if (slot === null) return reports.report(Finding.operator(issueOP01, this.tree.span(name), this.tree.span(base)));
        const next = rowCount(this.rows.operatorGroups);
        const known = this.rows.operators.insert(owner.index(), slot.position(), next);
        if (known === null) appendRow(this.rows.operatorGroups, new OperatorGroup(table.id.position, slot, Family.single(method)));
        else {
            const extended = this.rows.heads.extend(rowAt(this.rows.operatorGroups, known).family, method, this.tree.definitionCount());
            replaceRow(this.rows.operatorGroups, known, new OperatorGroup(table.id.position, slot, extended));
        }
        this.rows.operatorMethods.insert(method.index(), 0, known ?? next);
        return true;
    }

    private bindInput(this: mut<Bindings>, locals: LexicalNames,
        owner: DeclarationId, site: NodeId, binder: NodeId | null): void {
        if (!this.tree.kind(site).same(formTypeName) || this.wildcardOwner(site) !== null) return;
        if (binder !== null && this.tree.childCount(binder) !== 2) return;
        const name = this.tree.nameId(site);
        const local = locals.resolve(name.index());
        const slot = this.signaturePosition(owner, name);
        let source: InputSource;
        if (local !== 0) source = InputSource.fromLocal(new NodeId(local - 1));
        else if (slot !== null) source = parameterInput;
        else {
            const variable = this.variable(owner.index(), name);
            if (variable !== null) {
                const binding = this.rows.heads.sourceType(variable);
                if (this.tree.childCount(binding.site) === 2 && this.tree.constraintHead(this.tree.child(binding.site, 1)).index() >= this.rows.resolutions.count()) return;
                if (this.staticParameter(owner, name) !== null) return;
            }
            const value = this.moduleValue(site);
            const constant = value === null ? null : value.constant();
            if (constant === null) return;
            source = InputSource.fromConstant(constant);
        }
        if (binder !== null) this.rows.inputBinders.insert(site.index(), 0, binder.index());
        this.rows.inputs.insert(site.index(), 0, rowCount(this.rows.sources));
        appendRow(this.rows.sources, source);
    }

    private bindExtent(this: mut<Bindings>, locals: LexicalNames,
        owner: DeclarationId, list: NodeId): void {
        const site = this.tree.child(list, this.tree.childCount(list) - 1);
        this.rows.inputBinders.insert(site.index(), 1, 0);
        this.bindInput(locals, owner, site, null);
    }

    private bindInputs(this: mut<Bindings>, locals: LexicalNames,
        owner: DeclarationId, list: NodeId, parameters: NodeId | null): void {
        const offset: uint32 = parameters === null ? 0 : 1;
        if (parameters !== null && this.tree.childCount(list) !== this.tree.childCount(parameters) + offset) return;
        for (let index: uint32 = offset; index < this.tree.childCount(list); index += 1) {
            const binder = parameters === null ? null : this.tree.child(parameters, index - offset);
            const site = this.tree.child(list, index);
            this.bindInput(locals, owner, site, binder);
        }
    }

    private resolveNames(this: mut<Bindings>, reports: mut<Reports>): boolean {
        let locals = new LexicalNames(this.tree.nameCount());
        let arrows = new NodeList();
        let pendingArrow: NodeId | null = null;
        let inlineCall: NodeId | null = null;
        let pendingCatch: NodeId | null = null;
        let pendingCall: NodeId | null = null;
        let patternCall: NodeId | null = null;
        let patternEnd: uint32 = 0;
        let missing = new NodeList();
        let next: uint32 = 0;
        for (let position: uint32 = 0; position < this.tree.count(); position += 1) {
            const node = new NodeId(position);
            const kind = this.tree.kind(node);
            if (next < this.tree.definitionCount() && this.tree.definition(next).index() === position) {
                const list = this.tree.typeParameters(node);
                if (list !== null && !bindParameters(this.tree, this.rows, new DeclarationId(next), list, reports)) return false;
                next += 1;
            }
            locals.leave(position);
            while (arrows.count() !== 0 && this.tree.subtreeEnd(arrows.at(arrows.count() - 1)) <= position) arrows.pop();
            const arrow = pendingArrow !== null && this.tree.arrowBody(pendingArrow).index() === position ? pendingArrow : null;
            if (arrow !== null) {
                if (!locals.enter(this.tree, this.declarationAt(next - 1), arrow, this, reports, arrow)) return false;
                arrows.append(arrow);
                pendingArrow = null;
            }
            if (kind.same(formCall) && this.tree.argumentCount(node) === 1 && this.tree.typeArguments(node) === null
                && this.tree.kind(this.tree.ungroup(this.tree.child(node, 0))).same(formValueName)
                && this.tree.kind(this.tree.ungroup(this.tree.argument(node, 0))).same(formArrow)) inlineCall = node;
            if (kind.same(formArrow)) {
                const target = inlineCall === null ? null : this.coreValue(this.callTarget(this.declarationAt(next - 1), inlineCall));
                if (target === null || !target.isUnsafeOperation() || this.tree.parameterCount(node) !== 0) pendingArrow = node;
                inlineCall = null;
            }
            if (kind.same(formCatch)) pendingCatch = node;
            if (kind.same(formBlock) || kind.same(formFor)) {
                const owner = this.declarationAt(next - 1);
                if (pendingCatch !== null && !locals.enter(this.tree, owner, pendingCatch, this, reports, pendingCatch)) return false;
                if (!locals.enter(this.tree, owner, node, this, reports, arrow ?? pendingCatch ?? node)) return false;
                pendingCatch = null;
                this.rows.resolutions.append(this.tree.fileCount() + this.rows.blocks.count());
                this.rows.owners.append(next - 1);
                this.rows.blocks.append(position);
                continue;
            }
            if (kind.same(formOriginMap) && !this.originTerm(node)) {
                if (!reports.report(Finding.simple(issueSIG08, this.tree.span(node)))) return false;
                const end = this.tree.subtreeEnd(node);
                if (!reports.admitWork(chargeBinding.work, end - position, this.tree.span(node))) return false;
                for (let term = position; term < end; term += 1) this.rows.originTerms.insert(term, 0, position);
            }
            if (this.originTerm(node)) {
                this.rows.resolutions.append(0);
                continue;
            }
            if (kind.same(formThis) && arrows.count() !== 0) {
                const definition = this.tree.definition(next - 1);
                if ((this.tree.kind(definition).same(formMethod) || this.tree.kind(definition).same(formConstructor))
                    && !this.rows.captures.record(this.tree, arrows, node, definition, reports)) return false;
            }
            if (kind.same(formParameter)) {
                const owner = this.declarationAt(next - 1);
                const name = this.tree.child(node, 0);
                const binder = this.staticParameter(owner, this.tree.nameId(name));
                if (binder !== null && binder.owner.index() === owner.index()
                    && !reports.report(Finding.duplicate(this.tree.span(name), this.tree.span(this.tree.child(binder.site, 0))))) return false;
            }
            if (kind.same(formOperatorBase)) {
                const method = this.declarationAt(next - 1);
                if (!this.bindOperator(method, node, reports)) return false;
            }
            if (kind.same(formDecoratorName)) {
                const binding = this.moduleValue(node);
                const value = this.coreValue(binding);
                const name = this.tree.nameId(node);
                const target = this.tree.kind(this.tree.definition(next - 1));
                if (value !== null && ((value.isReferenceDecorator() && target.same(formClass))
                    || ((value.isDropDecorator() || value.isFinishDecorator()) && target.same(formMethod)))) {
                    this.rows.decorators.insert(next - 1, 0, value.id.position);
                } else if (!this.broken(name, false)) {
                    const first = binding === null ? null : binding.firstSource();
                    const origin = first !== null ? this.nameNode(first)
                        : binding !== null && binding.absence() ? null : this.symbols.importedType(name);
                    if (!reports.report(Finding.invalidDecorator(this.tree.span(node), this.tree.spelling(node),
                        origin === null ? null : this.tree.span(origin)))) return false;
                }
            }
            if (kind.same(formCall) && this.tree.typeArguments(node) !== null) {
                const head = this.tree.ungroup(this.tree.child(node, 0));
                if (this.tree.kind(head).same(formValueName) || (this.tree.kind(head).same(formMember)
                    && this.tree.kind(this.tree.ungroup(this.tree.child(head, 0))).same(formValueName))) pendingCall = node;
            }
            let factory = false;
            if (kind.same(formTypeArguments) && pendingCall !== null) {
                const owner = this.declarationAt(next - 1);
                const binding = this.callTarget(owner, pendingCall);
                const value = this.coreValue(binding);
                if (value !== null && value.isPatternOperation()) {
                    patternCall = pendingCall;
                    patternEnd = this.tree.subtreeEnd(node);
                }
                factory = binding === null && this.tree.childCount(node) === 1 && this.finFactory(owner, pendingCall) !== null;
                pendingCall = null;
            }
            if (kind.same(formTypeArguments) && position >= patternEnd) {
                const owner = this.declarationAt(next - 1);
                if (factory) this.bindExtent(locals, owner, node);
                else this.bindInputs(locals, owner, node, null);
            }
            if (position < patternEnd && patternCall !== null) {
                if (kind.same(formTypeApplication)) {
                    for (let slot: uint32 = 1; slot < this.tree.childCount(node); slot += 1) {
                        let argument = this.tree.child(node, slot);
                        while (this.tree.kind(argument).same(formGroupedType)) argument = this.tree.child(argument, 0);
                        if (this.tree.kind(argument).same(formTypeName) && this.tree.spelling(argument) === "_") {
                            this.rows.wildcards.insert(argument.index(), 0, patternCall.index());
                        }
                    }
                } else if ((kind.same(formTypeName) || kind.same(formTypeHead)) && this.tree.spelling(node) === "_") {
                    if (this.wildcardOwner(node) === null && !reports.report(Finding.simple(issueSIG10, this.tree.span(node)))) return false;
                    this.rows.resolutions.append(0);
                    continue;
                }
            }
            if (kind.same(formTypeName) || kind.same(formTypeHead)) {
                const name = this.tree.nameId(node);
                const declaration = next - 1;
                let target = this.variable(declaration, name) ?? this.symbols.type(this.rows.heads, name);
                if (target === 0 && !this.symbols.broken(name, false) && this.core().prelude) {
                    const core = typeRole(this.core().lookup(coreModule, this.tree.spelling(node)));
                    if (core !== null) target = core.id.position + 1;
                }
                this.rows.resolutions.append(target);
                if (target === 0 && !this.symbols.broken(name, false)) {
                    if (this.rows.inputBinders.lookup(position, 0) !== null) missing.append(node);
                    else if (this.inputSource(node) === null && !reports.report(Finding.missingType(this.tree.span(node), this.tree.spelling(node)))) return false;
                }
                if (kind.same(formTypeHead) && target !== 0 && position > 0) {
                    const application = new NodeId(position - 1);
                    const role = this.rows.heads.coreType(target);
                    if (!this.tree.kind(application).same(formTypeApplication)) continue;
                    if (role !== null && (role.isBorrowAccess() || role.isMutableAccess()
                        || role.isOriginContract()) && this.tree.childCount(application) >= 3) {
                        const first = this.tree.child(application, 2).index();
                        const end = this.tree.subtreeEnd(application);
                        if (!reports.admitWork(chargeBinding.work, end - first, this.tree.span(application))) return false;
                        for (let term = first; term < end; term += 1) this.rows.originTerms.insert(term, 0, application.index());
                    }
                    const source = this.rows.heads.sourceAt(target);
                    if (source !== null && source.position === null) {
                        const parameters = this.tree.typeParameters(source.site);
                        if (parameters !== null) {
                            const owner = this.declarationAt(declaration);
                            this.bindInputs(locals, owner, application, parameters);
                        }
                    } else if (role !== null && role.isCollection()
                        && this.tree.childCount(application) === role.arity() + 1) {
                        const owner = this.declarationAt(declaration);
                        this.bindExtent(locals, owner, application);
                    }
                }
            } else if (kind.same(formValueName) || kind.same(formConstructorName)) {
                this.rows.resolutions.append(locals.resolve(this.tree.nameId(node).index()));
                if (kind.same(formValueName) && arrows.count() !== 0) {
                    const owner = this.declarationAt(next - 1);
                    const value = this.expressionValue(owner, node);
                    if (value !== null) {
                        const slot = value.slot();
                        const root = slot === null ? value.local() : this.tree.parameter(this.definition(owner), slot);
                        if (root !== null && !this.rows.captures.record(this.tree, arrows, node, root, reports)) return false;
                    }
                }
                if (kind.same(formConstructorName)) {
                    const owner = this.declarationAt(next - 1);
                    const binding = this.expressionValue(owner, node);
                    const declared = binding === null ? null : binding.classOwner();
                    const role = this.coreValue(binding);
                    if (declared !== null) {
                        const parameters = this.tree.typeParameters(this.definition(declared));
                        if (parameters !== null) this.bindInputs(locals, owner, new NodeId(position - 1), parameters);
                    } else if (role !== null && role.isCollection()) {
                        const application = new NodeId(position - 1);
                        if (this.tree.childCount(application) === role.arity() + 1) {
                            this.bindExtent(locals, owner, application);
                        }
                    }
                }
            } else {
                this.rows.resolutions.append(0);
            }
            if (!kind.same(formArrow) && !kind.callable() && !kind.same(formConstructor) && !kind.same(formFunctionType)) continue;
            for (let slot: uint32 = 0; slot < this.tree.parameterCount(node); slot += 1) {
                const binding = this.tree.child(this.tree.parameter(node, slot), 0);
                const previous = this.rows.parameters.insert(position, this.tree.nameId(binding).index(), slot);
                if (previous !== null && !kind.same(formArrow)) {
                    const first = this.tree.child(this.tree.parameter(node, previous), 0);
                    if (!reports.report(Finding.duplicate(this.tree.span(binding), this.tree.span(first)))) return false;
                }
            }
        }
        for (let index: uint32 = 0; index < missing.count(); index += 1) {
            const node = missing.at(index);
            if (this.staticInput(node) === null && !reports.report(Finding.missingType(this.tree.span(node), this.tree.spelling(node)))) return false;
        }
        return true;
    }
}

function heads(syntax: Syntax, rows: mut<BindingRows>, reports: mut<Reports>): boolean {
    const count = syntax.definitionCount();
    for (let position: uint32 = 0; position < count; position += 1) {
        const definition = syntax.definition(position);
        const name = syntax.definitionName(definition);
        rows.names.append(name.index());
        const kind = syntax.kind(definition);
        const id = new DeclarationId(position);
        const parent = syntax.containingDeclaration(position);
        if (parent !== null && kind.same(formField)) {
            const slot = rows.fieldSlots.at(parent);
            rows.fields.insert(parent, slot, position);
            rows.fieldSlots.append(slot);
            rows.fieldSlots.replace(parent, slot + 1);
        } else rows.fieldSlots.append(0);
        if (parent !== null) {
            if (syntax.operatorKey(definition) !== null) continue;
            const slot: uint32 = kind.same(formConstructor) ? 0 : syntax.nameId(name).index() + 1;
            const previous = kind.same(formStaticMethod) ? rows.staticMembers.insert(parent, slot, position)
                : rows.members.insert(parent, slot, position);
            if (previous !== null) {
                const first = syntax.definitionName(syntax.definition(previous));
                if (!reports.report(Finding.duplicate(syntax.span(name), syntax.span(first)))) return false;
            }
            if (kind.same(formField)) continue;
        }
        if (kind.same(formTypeAlias) || kind.same(formInterface) || kind.same(formClass)) {
            const previous = rows.heads.declareNamedType(syntax.nameId(name), new TypeBinding(id, definition, null));
            if (previous !== null) {
                const first = syntax.definitionName(previous.site);
                if (!reports.report(Finding.duplicate(syntax.span(name), syntax.span(first)))) return false;
                continue;
            }
            if (!kind.same(formClass)) continue;
        }
        if (parent !== null) continue;
        const conflict = rows.heads.declare(syntax, syntax.nameId(name), id);
        if (conflict !== null) {
            const first = syntax.definitionName(syntax.definition(conflict.index()));
            if (!reports.report(Finding.duplicate(syntax.span(name), syntax.span(first)))) return false;
        }
    }
    rows.heads.close(syntax);
    return true;
}

function bindParameters(syntax: Syntax, rows: mut<BindingRows>, declaration: DeclarationId, list: NodeId,
    reports: mut<Reports>): boolean {
    for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
        const site = syntax.child(list, slot);
        const name = syntax.child(site, 0);
        const key = syntax.nameId(name).index();
        const prior = rows.variables.lookup(declaration.index(), key);
        if (prior !== null) {
            const first = syntax.child(rows.heads.sourceType(prior).site, 0);
            if (!reports.report(Finding.duplicate(syntax.span(name), syntax.span(first)))) return false;
            continue;
        }
        const code = rows.heads.declareType(new TypeBinding(declaration, site, slot));
        rows.variables.insert(declaration.index(), key, code);
    }
    return true;
}

export function bindProject(closure: owned<Closure>, prelude: boolean, reports: mut<Reports>): Bindings | null {
    if (reports.stopped()) return null;
    if (!closure.syntax.admitPass(chargeBinding, reports)) return null;
    let rows = new BindingRows(closure.syntax, prelude);
    if (!heads(closure.syntax, rows, reports)) return null;
    const symbols = Links.bind(closure, rows.heads, reports);
    if (symbols === null) return null;
    return Bindings.resolve(closure.syntax, move(rows), move(symbols), reports);
}
