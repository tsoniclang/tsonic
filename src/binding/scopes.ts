import { legacyBody, legacyConstantValue, legacyConstraintHead, legacyIsExported, legacyKind, legacyNameId,
    legacyParameter, legacySpelling, legacyUngroup, formBlock, formClass, formConstructorName, formField,
    formFor, formMember, formModuleConstant, formStaticMethod, formTypeHead, formTypeName, formValueName } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { chargeBinding } from "../diagnostics/dimensions.js";
import { issueBIND04, issueLINK06 } from "../diagnostics/codes.js";
import { coreModule } from "../names/standard.js";
import { type CoreDeclaration, type CoreCatalog, valueRole } from "../model/core.js";
import { type DeclarationId, type ScopeId, type DeclarationDomain, type ScopeDomain } from "../base/ids.js";
import { type NameId, type NodeId, type Node } from "../syntax/node.js";
import type { SlotOperator } from "../syntax/operators.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { move, Error, invalidRange, isUint32, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { rowAt } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import type { Closure } from "../names/closure.js";
import { Family, Links, ValueBinding, type NamedLink, TypeBinding } from "./links.js";
import type { CaptureUse } from "./locals.js";
import { StaticInput, extentInput, type InputSource, absentValue, sameOperatorFamily, type OperatorGroup, BindingRows,
    heads } from "./binding-rows.js";
import { resolveNames } from "./resolve-names.js";

export class Bindings {
    readonly tree: Syntax;
    rows: BindingRows;
    readonly symbols: Links;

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
        const key = legacyNameId(syntax, node);
        if (this.broken(key, false)) return null;
        const imported = this.symbols.importedType(key);
        reports.report(imported === null ? Finding.named(issueBIND04, syntax.span(node), legacySpelling(syntax, node), null)
            : Finding.named(issueLINK06, syntax.span(node), legacySpelling(syntax, node), syntax.span(imported)));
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
        return new Id<ScopeDomain>(this.tree.fileOf(this.definition(id)).position);
    }

    scopeCount(): uint32 { return this.rows.owners.count() + this.tree.fileCount(); }
    count(): uint32 { return this.tree.definitionCount(); }

    declarationAt(position: uint32): DeclarationId {
        if (!isUint32(position) || position >= this.count()) invalidRange("Invalid declaration");
        return new Id<DeclarationDomain>(position);
    }

    definition(id: DeclarationId): NodeId { return this.tree.definition(id.position); }
    nameNode(id: DeclarationId): NodeId { return new Id<Node>(this.rows.names.at(id.position)); }

    extent(id: DeclarationId): uint32 { return this.tree.definitionEnd(id.position); }

    parent(id: DeclarationId): DeclarationId | null {
        const position = this.tree.containingDeclaration(id.position);
        return position === null ? null : this.declarationAt(position);
    }

    fieldCount(owner: DeclarationId): uint32 {
        if (!legacyKind(this.tree, this.definition(owner)).same(formClass)) throw new Error("Expected a class layout");
        return this.rows.fieldSlots.at(owner.position);
    }

    fieldAt(owner: DeclarationId, slot: uint32): DeclarationId {
        if (!isUint32(slot) || slot >= this.fieldCount(owner)) invalidRange("Invalid field position");
        const position = this.rows.fields.lookup(owner.position, slot);
        if (position === null) throw new Error("Missing field");
        return new Id<DeclarationDomain>(position);
    }

    fieldPosition(owner: DeclarationId, field: DeclarationId): uint32 {
        if (!legacyKind(this.tree, this.definition(field)).same(formField) || !this.tree.belongsTo(field.position, owner.position)) {
            throw new Error("Field outside receiver class");
        }
        return this.rows.fieldSlots.at(field.position);
    }

    initializer(owner: DeclarationId): DeclarationId | null {
        const member = this.rows.members.lookup(owner.position, 0);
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
            ? legacyNameId(syntax, site) : destination.findName(legacySpelling(syntax, site));
        if (name === null) return null;
        const member = members.lookup(owner.position, name.position + 1);
        return member === null ? null : this.declarationAt(member);
    }

    blockScope(id: DeclarationId): ScopeId {
        return this.scopeOf(legacyBody(this.tree, this.definition(id)));
    }

    scopeOf(block: NodeId): ScopeId {
        const kind = legacyKind(this.tree, block);
        if (!kind.same(formBlock) && !kind.same(formFor)) throw new Error("Expected lexical scope");
        return new Id<ScopeDomain>(this.rows.resolutions.at(block.position));
    }

    ownerOf(scope: ScopeId): DeclarationId | null {
        if (scope.position < this.tree.fileCount()) return null;
        return this.declarationAt(this.rows.owners.at(scope.position - this.tree.fileCount()));
    }

    blockNode(scope: ScopeId): NodeId {
        if (scope.position < this.tree.fileCount()) throw new Error("Module scope has no block");
        return new Id<Node>(this.rows.blocks.at(scope.position - this.tree.fileCount()));
    }

    wildcardOwner(site: NodeId): NodeId | null {
        const owner = this.rows.wildcards.lookup(site.position, 0);
        return owner === null ? null : new Id<Node>(owner);
    }

    variable(owner: uint32, name: NameId): uint32 | null {
        const syntax = this.syntax();
        const local = this.rows.variables.lookup(owner, name.position);
        if (local !== null) return local;
        const parent = syntax.containingDeclaration(owner);
        if (parent === null || legacyKind(syntax, syntax.definition(owner)).same(formStaticMethod)) return null;
        return this.rows.variables.lookup(parent, name.position);
    }

    staticParameter(owner: DeclarationId, name: NameId): TypeBinding | null {
        const code = this.variable(owner.position, name);
        if (code === null) return null;
        const variable = this.rows.heads.sourceType(code);
        return this.staticBound(variable.site) === null ? null : variable;
    }

    staticBound(binder: NodeId): NodeId | null {
        const syntax = this.syntax();
        if (syntax.childCount(binder) !== 2) return null;
        const bound = syntax.child(binder, 1);
        const binding = this.coreType(legacyConstraintHead(syntax, bound));
        return binding !== null && binding.isComptimeOperation() ? bound : null;
    }

    valueParameter(owner: DeclarationId, name: NameId): NodeId | null {
        const slot = this.signaturePosition(owner, name);
        if (slot !== null) return legacyParameter(this.tree, this.definition(owner), slot);
        const input = this.staticParameter(owner, name);
        return input !== null && input.owner.position === owner.position ? input.site : null;
    }

    hasInputCandidates(): boolean { return this.rows.inputs.count() !== 0 && this.rows.inputBinders.count() !== 0; }

    extentArgument(site: NodeId): boolean { return this.rows.inputBinders.lookup(site.position, 1) !== null; }

    staticInput(site: NodeId): StaticInput | null {
        if (this.extentArgument(site)) return this.rows.inputs.lookup(site.position, 0) === null ? null : extentInput;
        const target = this.rows.inputBinders.lookup(site.position, 0);
        if (target === null) return null;
        const binder = new Id<Node>(target);
        return this.staticBound(binder) === null ? null : new StaticInput(binder);
    }

    inputSource(site: NodeId): InputSource | null {
        const index = this.rows.inputs.lookup(site.position, 0);
        if (index === null) return null;
        if (this.rows.inputBinders.lookup(site.position, 0) !== null && this.staticInput(site) === null) return null;
        return rowAt(this.rows.sources, index);
    }

    originTerm(site: NodeId): boolean {
        return this.rows.originTerms.lookup(site.position, 0) !== null;
    }

    originParameter(signature: NodeId, name: NodeId): uint32 | null {
        return this.rows.parameters.lookup(signature.position, legacyNameId(this.tree, name).position);
    }

    private typeCode(site: NodeId): uint32 {
        const form = legacyKind(this.tree, site);
        if (!form.same(formTypeHead) && !form.same(formTypeName)) throw new Error("Not a type occurrence");
        return this.rows.resolutions.at(site.position);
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
        const group = this.rows.operatorMethods.lookup(id.position, 0);
        return group === null ? null : rowAt(this.rows.operatorGroups, group);
    }

    operatorFamily(owner: DeclarationId, operator: SlotOperator): Family | null {
        const group = this.rows.operators.lookup(owner.position, operator.position);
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
        const position = this.rows.decorators.lookup(id.position, 0);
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
        return this.rows.parameters.lookup(this.definition(id).position, name.position);
    }

    callTarget(owner: DeclarationId, call: NodeId): ValueBinding | null {
        const syntax = this.syntax();
        const name = legacyUngroup(syntax, syntax.child(call, 0));
        return legacyKind(syntax, name).same(formValueName) ? this.expressionValue(owner, name) : null;
    }

    finFactory(owner: DeclarationId, call: NodeId): CoreDeclaration | null {
        const syntax = this.syntax();
        const member = legacyUngroup(syntax, syntax.child(call, 0));
        if (!legacyKind(syntax, member).same(formMember) || legacySpelling(syntax, syntax.child(member, 1)) !== "from") return null;
        const base = legacyUngroup(syntax, syntax.child(member, 0));
        if (!legacyKind(syntax, base).same(formValueName)) return null;
        const value = this.coreValue(this.expressionValue(owner, base));
        return value !== null && value.isCollection() && value.name === "Fin" ? value : null;
    }

    expressionValue(owner: DeclarationId, node: NodeId): ValueBinding | null {
        const syntax = this.syntax();
        const definition = this.definition(owner);
        if (!legacyKind(syntax, definition).same(formModuleConstant)) return this.value(this.blockScope(owner), node);
        if ((!legacyKind(syntax, node).same(formValueName) && !legacyKind(syntax, node).same(formConstructorName))
            || node.position < legacyConstantValue(syntax, definition).position || node.position >= this.extent(owner)) {
            throw new Error("Expected value in this initializer");
        }
        const row = this.rows.resolutions.at(node.position);
        return row === 0 ? this.moduleValue(node) : ValueBinding.localValue(new Id<Node>(row - 1));
    }

    value(scope: ScopeId, node: NodeId): ValueBinding | null {
        const syntax = this.syntax();
        const owner = this.ownerOf(scope);
        if (owner === null || (!legacyKind(syntax, node).same(formValueName) && !legacyKind(syntax, node).same(formConstructorName))
            || node.position <= this.blockNode(scope).position || node.position >= syntax.subtreeEnd(this.blockNode(scope))) {
            throw new Error("Expected value in this module");
        }
        const row = this.rows.resolutions.at(node.position);
        if (row !== 0) return ValueBinding.localValue(new Id<Node>(row - 1));
        const name = legacyNameId(syntax, node);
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
        const name = legacyNameId(syntax, node);
        const value = this.symbols.value(this.rows.heads, name, false);
        if (value !== null) return value;
        if (this.broken(name, false) || this.symbols.importedType(name) !== null) return null;
        const text = legacySpelling(syntax, node);
        if (text === "undefined") return absentValue;
        const core = this.core().prelude ? this.core().lookup(coreModule, text) : null;
        const role = valueRole(core);
        return role === null ? null : ValueBinding.standard(role);
    }

    exported(id: DeclarationId): boolean {
        return legacyIsExported(this.tree, this.definition(id));
    }

    static resolve(syntax: owned<Syntax>, rows: owned<BindingRows>, symbols: owned<Links>, reports: mut<Reports>): Bindings | null {
        let owner = new Bindings(move(syntax), move(rows), move(symbols));
        return resolveNames(owner, reports) ? move(owner) : null;
    }
}

export function bindProject(syntax: owned<Syntax>, closure: Closure, prelude: boolean, reports: mut<Reports>): Bindings | null {
    if (reports.stopped()) return null;
    if (!syntax.admitPass(chargeBinding, reports)) return null;
    let rows = new BindingRows(syntax, prelude);
    if (!heads(syntax, rows, reports)) return null;
    const symbols = Links.bind(syntax, closure, rows.heads, reports);
    if (symbols === null) return null;
    return Bindings.resolve(move(syntax), move(rows), move(symbols), reports);
}
