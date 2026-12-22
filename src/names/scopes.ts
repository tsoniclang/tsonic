import { Id } from "../base/id.js";
import { chargeBinding } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, invalidRange, is, isUint32, move, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { constructorNameRole, decoratorNameRole, operatorBaseName, valueNameRole } from "../syntax/leaves.js";
import type { NameId, NodeId } from "../syntax/node.js";
import type { SlotOperator } from "../syntax/operators.js";
import { Identifier } from "../syntax/production.js";
import type { Syntax } from "../syntax/tree.js";
import type { CaptureUse } from "./captures.js";
import type { Closure } from "./closure.js";
import type { CoreCatalog, CoreDeclaration } from "./core.js";
import { exported, nameId, type DeclarationId, type ScopeId, type Declaration, type Scope } from "./declaration.js";
import { Links } from "./links.js";
import { bodyOf } from "./locals.js";
import { Declarations, sameOperatorFamily, type OperatorGroup } from "./members.js";
import { missingValue, Resolution, Resolver } from "./resolve-names.js";
import { Family, type InputSource, type NamedLink, type StaticInput, type TypeBinding,
    type TypeTarget, type ValueBinding } from "./symbol.js";

export class Bindings {
    private readonly tree: Syntax;
    private readonly declared: Declarations;
    private readonly rows: Resolution;
    private readonly symbols: Links;

    constructor(syntax: owned<Syntax>, declared: owned<Declarations>, rows: owned<Resolution>, symbols: owned<Links>) {
        this.tree = move(syntax);
        this.declared = move(declared);
        this.rows = move(rows);
        this.symbols = move(symbols);
    }

    syntax(): borrow<Syntax> { return this.tree; }
    core(): borrow<CoreCatalog> { return this.declared.heads.core; }

    captureCount(arrow: NodeId): uint32 { return this.rows.captures.count(arrow); }

    capture(arrow: NodeId, index: uint32): CaptureUse { return this.rows.captures.at(arrow, index); }

    link(site: NodeId): NamedLink | null { return this.symbols.link(site); }
    broken(name: NameId, external: boolean): boolean { return this.symbols.broken(name, external); }
    missingValue(node: NodeId, reports: mut<Reports>): null {
        return missingValue(this.tree, this.symbols, node, reports);
    }

    family(name: NameId): Family | null {
        const value = this.symbols.value(this.declared.heads, name, false);
        return is<Family>(value) ? value : null;
    }

    overload(family: Family, position: uint32): DeclarationId {
        return this.declared.heads.families.at(family, position);
    }

    exportedValue(name: NameId): ValueBinding | null {
        return this.symbols.value(this.declared.heads, name, true);
    }

    moduleScope(id: DeclarationId): ScopeId {
        return new Id<Scope>(this.tree.fileOf(this.definition(id)).position);
    }

    scopeCount(): uint32 { return this.rows.scopes.count(); }
    count(): uint32 { return this.declared.rows.count(); }

    declarationAt(position: uint32): DeclarationId {
        if (!isUint32(position) || position >= this.count()) invalidRange("Invalid declaration");
        return new Id<Declaration>(position);
    }

    declaration(id: DeclarationId): Declaration { return this.declared.rows.at(id); }

    definition(id: DeclarationId): NodeId { return this.declaration(id).definition; }
    nameNode(id: DeclarationId): NodeId { return this.declaration(id).name; }
    extent(id: DeclarationId): uint32 { return this.declaration(id).end; }
    parent(id: DeclarationId): DeclarationId | null { return this.declaration(id).parent; }

    fieldCount(owner: DeclarationId): uint32 { return this.declared.members.fieldCount(owner); }

    fieldAt(owner: DeclarationId, slot: uint32): DeclarationId { return this.declared.members.field(owner, slot); }

    fieldPosition(owner: DeclarationId, field: DeclarationId): uint32 {
        return this.declared.members.position(owner, field);
    }

    initializer(owner: DeclarationId): DeclarationId | null { return this.declared.members.initializer(owner); }

    instanceMember(owner: DeclarationId, site: NodeId): DeclarationId | null {
        return this.declared.members.lookup(this.tree, owner, site, false);
    }

    staticMember(owner: DeclarationId, site: NodeId): DeclarationId | null {
        return this.declared.members.lookup(this.tree, owner, site, true);
    }

    blockScope(id: DeclarationId): ScopeId {
        const body = bodyOf(this.tree, this.definition(id));
        if (body === null) throw new Error("Expected function");
        return this.scopeOf(body);
    }

    ownerOf(node: NodeId): DeclarationId | null { return this.rows.owners.at(node); }
    scopeOf(node: NodeId): ScopeId { return this.rows.scopes.at(node); }

    scopeOwner(scope: ScopeId): DeclarationId | null { return this.rows.scopes.row(scope).owner; }

    blockNode(scope: ScopeId): NodeId { return this.rows.scopes.row(scope).root; }

    wildcardOwner(site: NodeId): NodeId | null { return this.rows.inputs.wildcard(site); }

    staticBound(binder: NodeId): NodeId | null { return this.rows.inputs.staticBound(this.tree, binder); }
    hasInputCandidates(): boolean { return this.rows.inputs.hasCandidates(); }
    extentArgument(site: NodeId): boolean { return this.rows.inputs.extent(site); }
    staticInput(site: NodeId): StaticInput | null { return this.rows.inputs.staticInput(this.tree, site); }
    inputSource(site: NodeId): InputSource | null { return this.rows.inputs.source(this.tree, site); }
    originTerm(site: NodeId): boolean { return this.rows.inputs.origins.lookup(site.position, 0) !== null; }

    originParameter(signature: NodeId, name: NodeId): uint32 | null {
        return this.rows.inputs.parameters.lookup(signature.position, nameId(this.tree, name).position);
    }

    typeTarget(node: NodeId): TypeTarget | null { return this.rows.inputs.types.at(node); }

    hasType(site: NodeId): boolean { return this.typeTarget(site) !== null; }

    sourceType(site: NodeId): TypeBinding | null {
        const target = this.typeTarget(site);
        return is<CoreDeclaration>(target) ? null : target;
    }

    coreType(site: NodeId): CoreDeclaration | null {
        const target = this.typeTarget(site);
        return is<CoreDeclaration>(target) ? target : null;
    }

    linkSource(link: NamedLink): TypeBinding | null {
        return is<CoreDeclaration>(link.type) ? null : link.type;
    }

    linkCore(link: NamedLink): CoreDeclaration | null {
        return is<CoreDeclaration>(link.type) ? link.type : null;
    }

    operatorMethod(id: DeclarationId): OperatorGroup | null { return this.rows.operators.method(id); }

    operatorFamily(owner: DeclarationId, operator: SlotOperator): Family | null {
        return this.rows.operators.family(owner, operator);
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

    decorator(id: DeclarationId): CoreDeclaration | null { return this.rows.decorators.at(id); }

    parameterPosition(scope: ScopeId, name: NameId): uint32 | null {
        const id = this.scopeOwner(scope);
        return id === null ? null : this.signaturePosition(id, name);
    }

    signaturePosition(id: DeclarationId, name: NameId): uint32 | null {
        return this.rows.inputs.parameters.lookup(this.definition(id).position, name.position);
    }

    callTarget(call: NodeId): ValueBinding | null { return this.rows.callTarget(this.tree, call); }

    finFactory(call: NodeId): CoreDeclaration | null { return this.rows.finFactory(this.tree, call); }

    value(node: NodeId): ValueBinding | null {
        const data = this.tree.production(node);
        if (!is<Identifier>(data) || (!data.role.same(valueNameRole) && !data.role.same(constructorNameRole)
            && !data.role.same(operatorBaseName) && !data.role.same(decoratorNameRole))) {
            throw new Error("Expected value name");
        }
        return this.rows.values.at(node);
    }

    expressionValue(owner: DeclarationId, node: NodeId): ValueBinding | null {
        const actual = this.ownerOf(node);
        if (actual === null || !actual.same(owner)) throw new Error("Value outside declaration");
        return this.value(node);
    }

    scopedValue(scope: ScopeId, node: NodeId): ValueBinding | null {
        const owner = this.scopeOwner(scope);
        const block = this.blockNode(scope);
        if (owner === null || node.position <= block.position || node.position >= this.tree.subtreeEnd(block)) {
            throw new Error("Value outside scope");
        }
        return this.expressionValue(owner, node);
    }

    coreValue(binding: ValueBinding | null): CoreDeclaration | null {
        return is<CoreDeclaration>(binding) ? binding : null;
    }

    exported(id: DeclarationId): boolean { return exported(this.tree, this.definition(id)); }
}

export function bindProject(syntax: owned<Syntax>, closure: Closure, prelude: boolean, reports: mut<Reports>): Bindings | null {
    if (reports.stopped() || !syntax.admitPass(chargeBinding, reports)) return null;
    let declared = new Declarations(syntax, prelude);
    if (!declared.collect(syntax, reports)) return null;
    const symbols = Links.bind(syntax, closure, declared.heads, reports);
    if (symbols === null) return null;
    let rows = new Resolution(syntax);
    let resolver = new Resolver(syntax, declared, symbols, rows, reports);
    if (!resolver.run()) return null;
    return new Bindings(move(syntax), move(declared), move(rows), move(symbols));
}
