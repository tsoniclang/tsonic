import { NodeList } from "../model/id-lists.js";
import { unreachable, type Collection, type CoreCatalog, type CoreDecorator, type DecoratorKind, type CoreType, typeRole, valueRole } from "../model/core.js";
import { DeclarationId, type NameId, NodeId, ScopeId } from "../model/ids.js";
import { operatorKey, type SlotOperator } from "../model/operators.js";
import { Finding, type Reports } from "../model/issues.js";
import { Error, invalidRange, isUint32, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import type { Closure } from "./closure.js";
import { type Constant, Family, Heads, Links, type ModuleValue, type NamedLink, TypeBinding } from "./links.js";
import { Captures, type CaptureUse, LexicalNames } from "./locals.js";

export class StaticInput implements ImplicitlyCopyable {
    readonly binder: NodeId | null;
    constructor(binder: NodeId | null) { this.binder = binder; }
}

export const extentInput = new StaticInput(null);

class Local {
    readonly kind: "Local";
    readonly declaration: NodeId;
    constructor(declaration: NodeId) {
        this.kind = "Local";
        this.declaration = declaration;
    }
}

class Parameter {
    readonly kind: "Parameter";
    readonly slot: uint32;
    constructor(slot: uint32) {
        this.kind = "Parameter";
        this.slot = slot;
    }
}

class StaticParameter {
    readonly kind: "StaticParameter";
    readonly owner: DeclarationId;
    readonly binder: NodeId;

    constructor(owner: DeclarationId, binder: NodeId) {
        this.kind = "StaticParameter";
        this.owner = owner;
        this.binder = binder;
    }
}

export type InputSource = Local | Parameter | Constant;
export type ValueBinding = StaticParameter | Local | Parameter | ModuleValue | "Absence";

export function sameOperatorFamily(left: Family, right: Family): boolean {
    return left.first.index() === right.first.index();
}

function operatorPosition(slot: SlotOperator): uint32 {
    if (slot === "Add") return 0;
    if (slot === "Subtract") return 1;
    if (slot === "Multiply") return 2;
    if (slot === "Divide") return 3;
    if (slot === "Remainder") return 4;
    return unreachable(slot);
}

class OperatorGroup {
    readonly tablePosition: uint32;
    readonly operator: SlotOperator;
    family: Family;

    constructor(tablePosition: uint32, operator: SlotOperator, first: DeclarationId) {
        this.tablePosition = tablePosition;
        this.operator = operator;
        this.family = Family.single(first);
    }
}

class BindingRows {
    readonly syntax: Syntax;
    names: Uint32Vector;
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

    constructor(syntax: Syntax, core: CoreCatalog) {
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
        this.syntax = syntax;
        this.names = new Uint32Vector(count);
        this.blocks = new Uint32Vector(syntax.count());
        this.owners = new Uint32Vector(syntax.count());
        this.heads = new Heads(syntax, core);
        this.resolutions = new Uint32Vector(syntax.count());
    }
}

export class Bindings {
    private readonly rows: BindingRows;
    private readonly symbols: Links;

    constructor(rows: BindingRows, symbols: Links) {
        this.rows = rows;
        this.symbols = symbols;
    }

    core(): CoreCatalog { return this.rows.heads.core; }

    captureCount(arrow: NodeId): uint32 {
        const uses = this.rows.captures.uses(arrow);
        return uses === null ? 0 : rowCount(uses);
    }

    capture(arrow: NodeId, index: uint32): CaptureUse {
        const uses = this.rows.captures.uses(arrow);
        if (uses === null) invalidRange("Missing capture");
        return rowAt(uses, index);
    }

    link(site: NodeId): NamedLink | null { return this.symbols.link(site); }
    broken(name: NameId, external: boolean): boolean { return this.symbols.broken(name, external); }
    missingValue(node: NodeId, reports: mut<Reports>): null {
        const syntax = this.rows.syntax;
        const key = syntax.nameId(node);
        if (this.broken(key, false)) return null;
        const imported = this.symbols.importedType(key);
        reports.report(imported === null ? Finding.missingValue(syntax.span(node), syntax.spelling(node))
            : Finding.link("LINK06", syntax.span(node), syntax.spelling(node), syntax.span(imported)));
        return null;
    }

    family(name: NameId): Family | null {
        const value = this.symbols.value(name, false);
        return value !== null && value.kind === "Family" ? value : null;
    }

    overload(family: Family, position: uint32): DeclarationId {
        return this.rows.heads.overload(family, position);
    }

    exportedValue(name: NameId): Family | null {
        const value = this.symbols.value(name, true);
        return value !== null && value.kind === "Family" ? value : null;
    }

    moduleScope(id: DeclarationId): ScopeId {
        return new ScopeId(this.rows.syntax.fileOf(this.definition(id)).position);
    }

    scopeCount(): uint32 { return this.rows.owners.count() + this.rows.syntax.fileCount(); }
    count(): uint32 { return this.rows.syntax.definitionCount(); }

    declarationAt(position: uint32): DeclarationId {
        if (!isUint32(position) || position >= this.count()) invalidRange("Invalid declaration");
        return new DeclarationId(position);
    }

    definition(id: DeclarationId): NodeId { return this.rows.syntax.definition(id.index()); }
    nameNode(id: DeclarationId): NodeId { return new NodeId(this.rows.names.at(id.index())); }

    extent(id: DeclarationId): uint32 { return this.rows.syntax.definitionEnd(id.index()); }

    parent(id: DeclarationId): DeclarationId | null {
        const position = this.rows.syntax.containingDeclaration(id.index());
        return position === null ? null : this.declarationAt(position);
    }

    initializer(owner: DeclarationId): DeclarationId | null {
        const member = this.rows.members.lookup(owner.index(), 0);
        return member === null ? null : this.declarationAt(member);
    }

    member(owner: DeclarationId, site: NodeId, space: "Static" | "Instance"): DeclarationId | null {
        const syntax = this.rows.syntax;
        const source = syntax.fileOf(site);
        const destination = syntax.fileOf(this.definition(owner));
        const name = source === destination ? syntax.nameId(site) : destination.findName(syntax.spelling(site));
        if (name === null) return null;
        const members = space === "Static" ? this.rows.staticMembers : this.rows.members;
        const member = members.lookup(owner.index(), name.index() + 1);
        return member === null ? null : this.declarationAt(member);
    }

    blockScope(id: DeclarationId): ScopeId {
        return this.scopeOf(this.rows.syntax.body(this.definition(id)));
    }

    scopeOf(block: NodeId): ScopeId {
        const kind = this.rows.syntax.kind(block);
        if (kind !== "Block" && kind !== "For") throw new Error("Expected lexical scope");
        return new ScopeId(this.rows.resolutions.at(block.index()));
    }

    ownerOf(scope: ScopeId): DeclarationId | null {
        if (scope.index() < this.rows.syntax.fileCount()) return null;
        return this.declarationAt(this.rows.owners.at(scope.index() - this.rows.syntax.fileCount()));
    }

    blockNode(scope: ScopeId): NodeId {
        if (scope.index() < this.rows.syntax.fileCount()) throw new Error("Module scope has no block");
        return new NodeId(this.rows.blocks.at(scope.index() - this.rows.syntax.fileCount()));
    }

    wildcardOwner(site: NodeId): NodeId | null {
        const owner = this.rows.wildcards.lookup(site.index(), 0);
        return owner === null ? null : new NodeId(owner);
    }

    variable(owner: uint32, name: NameId): uint32 | null {
        const syntax = this.rows.syntax;
        const local = this.rows.variables.lookup(owner, name.index());
        if (local !== null) return local;
        const parent = syntax.containingDeclaration(owner);
        if (parent === null || syntax.kind(syntax.definition(owner)) === "StaticMethod") return null;
        return this.rows.variables.lookup(parent, name.index());
    }

    staticParameter(owner: DeclarationId, name: NameId): StaticParameter | null {
        const code = this.variable(owner.index(), name);
        if (code === null) return null;
        const variable = this.rows.heads.sourceType(code);
        return this.staticBound(variable.site) === null ? null : new StaticParameter(variable.owner, variable.site);
    }

    staticBound(binder: NodeId): NodeId | null {
        const syntax = this.rows.syntax;
        if (syntax.childCount(binder) !== 2) return null;
        const bound = syntax.child(binder, 1);
        const binding = this.typeBinding(syntax.constraintHead(bound));
        return binding !== null && binding.kind === "ComptimeOperation" ? bound : null;
    }

    valueParameter(owner: DeclarationId, name: NameId): NodeId | null {
        const slot = this.signaturePosition(owner, name);
        if (slot !== null) return this.rows.syntax.parameter(this.definition(owner), slot);
        const input = this.staticParameter(owner, name);
        return input !== null && input.owner.index() === owner.index() ? input.binder : null;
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
        return this.rows.parameters.lookup(signature.index(), this.rows.syntax.nameId(name).index());
    }

    typeBinding(site: NodeId): TypeBinding | CoreType | null {
        const form = this.rows.syntax.kind(site);
        if (form !== "TypeHead" && form !== "TypeName") throw new Error("Not a type occurrence");
        const row = this.rows.resolutions.at(site.index());
        return row === 0 ? null : this.rows.heads.typeAt(row);
    }

    operatorMethod(id: DeclarationId): OperatorGroup | null {
        const group = this.rows.operatorMethods.lookup(id.index(), 0);
        return group === null ? null : rowAt(this.rows.operatorGroups, group);
    }

    operatorFamily(owner: DeclarationId, operator: SlotOperator): Family | null {
        const group = this.rows.operators.lookup(owner.index(), operatorPosition(operator));
        return group === null ? null : rowAt(this.rows.operatorGroups, group).family;
    }

    hasOperator(owner: DeclarationId, slot: OperatorGroup): boolean {
        const family = this.operatorFamily(owner, slot.operator);
        return family !== null && sameOperatorFamily(family, slot.family);
    }

    hasDecorator(id: DeclarationId, kind: DecoratorKind): boolean {
        const binding = this.decorator(id);
        return binding !== null && binding.kind === kind;
    }

    decorator(id: DeclarationId): CoreDecorator | null {
        const position = this.rows.decorators.lookup(id.index(), 0);
        if (position === null) return null;
        const value = this.core().at(position);
        if (value.kind === "ReferenceDecorator" || value.kind === "DropDecorator" || value.kind === "FinishDecorator") return value;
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
        const syntax = this.rows.syntax;
        const name = syntax.ungroup(syntax.child(call, 0));
        return syntax.kind(name) === "ValueName" ? this.expressionValue(syntax, owner, name) : null;
    }

    finFactory(owner: DeclarationId, call: NodeId): Collection | null {
        const syntax = this.rows.syntax;
        const member = syntax.ungroup(syntax.child(call, 0));
        if (syntax.kind(member) !== "Member" || syntax.spelling(syntax.child(member, 1)) !== "from") return null;
        const base = syntax.ungroup(syntax.child(member, 0));
        if (syntax.kind(base) !== "ValueName") return null;
        const value = this.expressionValue(syntax, owner, base);
        return value !== "Absence" && value !== null && value.kind === "Collection" && value.name === "Fin" ? value : null;
    }

    expressionValue(syntax: Syntax, owner: DeclarationId, node: NodeId): ValueBinding | null {
        const definition = this.definition(owner);
        if (syntax.kind(definition) !== "ModuleConstant") return this.value(syntax, this.blockScope(owner), node);
        if (syntax !== this.rows.syntax || (syntax.kind(node) !== "ValueName" && syntax.kind(node) !== "ConstructorName")
            || node.index() < syntax.constantValue(definition).index() || node.index() >= this.extent(owner)) {
            throw new Error("Expected value in this initializer");
        }
        const row = this.rows.resolutions.at(node.index());
        return row === 0 ? this.moduleValue(node) : new Local(new NodeId(row - 1));
    }

    value(syntax: Syntax, scope: ScopeId, node: NodeId): ValueBinding | null {
        const owner = this.ownerOf(scope);
        if (syntax !== this.rows.syntax || owner === null || (syntax.kind(node) !== "ValueName" && syntax.kind(node) !== "ConstructorName")
            || node.index() <= this.blockNode(scope).index() || node.index() >= syntax.subtreeEnd(this.blockNode(scope))) {
            throw new Error("Expected value in this module");
        }
        const row = this.rows.resolutions.at(node.index());
        if (row !== 0) return new Local(new NodeId(row - 1));
        const name = syntax.nameId(node);
        const position = this.parameterPosition(scope, name);
        if (position !== null) return new Parameter(position);
        return this.staticParameter(owner, name) ?? this.moduleValue(node);
    }

    moduleValue(node: NodeId): ModuleValue | "Absence" | null {
        const syntax = this.rows.syntax;
        const name = syntax.nameId(node);
        const value = this.symbols.value(name, false);
        if (value !== null) return value;
        if (this.broken(name, false) || this.symbols.importedType(name) !== null) return null;
        const text = syntax.spelling(node);
        if (text === "undefined") return "Absence";
        const core = this.core().prelude ? this.core().lookup("Core", text) : null;
        return valueRole(core);
    }

    exported(syntax: Syntax, id: DeclarationId): boolean {
        if (syntax !== this.rows.syntax) throw new Error("Wrong source module");
        return syntax.isExported(this.definition(id));
    }
}

function heads(syntax: Syntax, rows: mut<BindingRows>, reports: mut<Reports>): boolean {
    const typeNames = rows.heads.typeNames;
    const count = syntax.definitionCount();
    for (let position: uint32 = 0; position < count; position += 1) {
        const definition = syntax.definition(position);
        const name = syntax.definitionName(definition);
        rows.names.append(name.index());
        const kind = syntax.kind(definition);
        const id = new DeclarationId(position);
        const parent = syntax.containingDeclaration(position);
        if (parent !== null) {
            if (syntax.operatorKey(definition) !== null) continue;
            const slot = kind === "Constructor" ? 0 : syntax.nameId(name).index() + 1;
            const members = kind === "StaticMethod" ? rows.staticMembers : rows.members;
            const previous = members.insert(parent, slot, position);
            if (previous !== null) {
                const first = syntax.definitionName(syntax.definition(previous));
                if (!reports.report(Finding.duplicate(syntax.span(name), syntax.span(first)))) return false;
            }
            if (kind === "Field") continue;
        }
        if (kind === "TypeAlias" || kind === "Interface" || kind === "Class") {
            const key = syntax.nameId(name).index();
            const previous = typeNames.at(key);
            if (previous === 0) {
                const code = rows.heads.declareType(new TypeBinding(id, definition, null));
                typeNames.replace(key, code);
            } else {
                const first = syntax.definitionName(rows.heads.sourceType(previous).site);
                if (!reports.report(Finding.duplicate(syntax.span(name), syntax.span(first)))) return false;
                continue;
            }
            if (kind !== "Class") continue;
        }
        if (parent !== null) continue;
        const conflict = rows.heads.declare(syntax.nameId(name), id);
        if (conflict !== null) {
            const first = syntax.definitionName(syntax.definition(conflict.index()));
            if (!reports.report(Finding.duplicate(syntax.span(name), syntax.span(first)))) return false;
        }
    }
    rows.heads.close();
    return true;
}

function bindParameters(syntax: Syntax, rows: mut<BindingRows>, declaration: DeclarationId, list: NodeId,
    variables: mut<PairIndex>, reports: mut<Reports>): boolean {
    for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
        const site = syntax.child(list, slot);
        const name = syntax.child(site, 0);
        const key = syntax.nameId(name).index();
        const prior = variables.lookup(declaration.index(), key);
        if (prior !== null) {
            const first = syntax.child(rows.heads.sourceType(prior).site, 0);
            if (!reports.report(Finding.duplicate(syntax.span(name), syntax.span(first)))) return false;
            continue;
        }
        const code = rows.heads.declareType(new TypeBinding(declaration, site, slot));
        variables.insert(declaration.index(), key, code);
    }
    return true;
}

function bindOperator(syntax: Syntax, bindings: Bindings, rows: mut<BindingRows>, method: DeclarationId,
    base: NodeId, reports: mut<Reports>): boolean {
    const table = bindings.moduleValue(base);
    const name = bindings.nameNode(method);
    const owner = bindings.parent(method);
    if (owner === null) throw new Error("Operator outside a class");
    if (table === null) {
        bindings.missingValue(base, reports);
        return !reports.stopped();
    }
    if (table === "Absence" || table.kind !== "OperatorTable") {
        const original = table === "Absence" ? null : table.kind === "Constructor" || table.kind === "Constant" ? bindings.nameNode(table.owner)
            : table.kind === "Family" ? bindings.nameNode(table.first) : null;
        return reports.report(Finding.operator("OP01", syntax.span(base), original === null ? null : syntax.span(original)));
    }
    const slot = operatorKey(syntax.spelling(name));
    if (slot === null) return reports.report(Finding.operator("OP01", syntax.span(name), syntax.span(base)));
    const next = rowCount(rows.operatorGroups);
    const known = rows.operators.insert(owner.index(), operatorPosition(slot), next);
    if (known === null) appendRow(rows.operatorGroups, new OperatorGroup(table.position, slot, method));
    else {
        const extended = rows.heads.extend(rowAt(rows.operatorGroups, known).family, method);
        editRow(rows.operatorGroups, known).family = extended;
    }
    rows.operatorMethods.insert(method.index(), 0, known ?? next);
    return true;
}

function bindInput(syntax: Syntax, bindings: Bindings, rows: mut<BindingRows>, locals: LexicalNames,
    owner: DeclarationId, site: NodeId, binder: NodeId | null): void {
    if (syntax.kind(site) !== "TypeName" || bindings.wildcardOwner(site) !== null) return;
    if (binder !== null && syntax.childCount(binder) !== 2) return;
    const name = syntax.nameId(site);
    const local = locals.resolve(name.index());
    const slot = bindings.signaturePosition(owner, name);
    let source: InputSource;
    if (local !== 0) source = new Local(new NodeId(local - 1));
    else if (slot !== null) source = new Parameter(slot);
    else {
        const variable = bindings.variable(owner.index(), name);
        if (variable !== null) {
            const binding = rows.heads.sourceType(variable);
            if (syntax.childCount(binding.site) === 2 && syntax.constraintHead(syntax.child(binding.site, 1)).index() >= rows.resolutions.count()) return;
            if (bindings.staticParameter(owner, name) !== null) return;
        }
        const value = bindings.moduleValue(site);
        if (value === "Absence" || value === null || value.kind !== "Constant") return;
        source = value;
    }
    if (binder !== null) rows.inputBinders.insert(site.index(), 0, binder.index());
    rows.inputs.insert(site.index(), 0, rowCount(rows.sources));
    appendRow(rows.sources, source);
}

function bindExtent(syntax: Syntax, bindings: Bindings, rows: mut<BindingRows>, locals: LexicalNames,
    owner: DeclarationId, list: NodeId): void {
    const site = syntax.child(list, syntax.childCount(list) - 1);
    rows.inputBinders.insert(site.index(), 1, 0);
    bindInput(syntax, bindings, rows, locals, owner, site, null);
}

function bindInputs(syntax: Syntax, bindings: Bindings, rows: mut<BindingRows>, locals: LexicalNames,
    owner: DeclarationId, list: NodeId, parameters: NodeId | null): void {
    const offset: uint32 = parameters === null ? 0 : 1;
    if (parameters !== null && syntax.childCount(list) !== syntax.childCount(parameters) + offset) return;
    for (let index: uint32 = offset; index < syntax.childCount(list); index += 1) {
        const binder = parameters === null ? null : syntax.child(parameters, index - offset);
        bindInput(syntax, bindings, rows, locals, owner, syntax.child(list, index), binder);
    }
}

export function bindProject(closure: Closure, reports: mut<Reports>): Bindings | null {
    if (reports.stopped()) return null;
    const syntax = closure.syntax;
    if (!syntax.admitPass("binding", reports)) return null;
    const rows = new BindingRows(syntax, closure.core);
    const variables = rows.variables;
    const locals = new LexicalNames(syntax.nameCount());
    let arrows = new NodeList();
    if (!heads(syntax, rows, reports)) return null;
    const symbols = Links.bind(closure, rows.heads, reports);
    if (symbols === null) return null;
    const bindings = new Bindings(rows, symbols);
    let pendingArrow: NodeId | null = null;
    let inlineCall: NodeId | null = null;
    let pendingCatch: NodeId | null = null;
    let pendingCall: NodeId | null = null;
    let patternCall: NodeId | null = null;
    let patternEnd: uint32 = 0;
    let missing = new NodeList();
    let next: uint32 = 0;
    for (let position: uint32 = 0; position < syntax.count(); position += 1) {
        const node = new NodeId(position);
        const kind = syntax.kind(node);
        if (next < syntax.definitionCount() && syntax.definition(next).index() === position) {
            const list = syntax.typeParameters(node);
            if (list !== null && !bindParameters(syntax, rows, new DeclarationId(next), list, variables, reports)) return null;
            next += 1;
        }
        locals.leave(position);
        while (arrows.count() !== 0 && syntax.subtreeEnd(arrows.at(arrows.count() - 1)) <= position) arrows.pop();
        const arrow = pendingArrow !== null && syntax.arrowBody(pendingArrow).index() === position ? pendingArrow : null;
        if (arrow !== null) {
            if (!locals.enter(syntax, bindings.declarationAt(next - 1), arrow, bindings, reports, arrow)) return null;
            arrows.append(arrow);
            pendingArrow = null;
        }
        if (kind === "Call" && syntax.argumentCount(node) === 1 && syntax.typeArguments(node) === null
            && syntax.kind(syntax.ungroup(syntax.child(node, 0))) === "ValueName"
            && syntax.kind(syntax.ungroup(syntax.argument(node, 0))) === "Arrow") inlineCall = node;
        if (kind === "Arrow") {
            const target = inlineCall === null ? null : bindings.callTarget(bindings.declarationAt(next - 1), inlineCall);
            if (target === "Absence" || target === null || target.kind !== "UnsafeOperation" || syntax.parameterCount(node) !== 0) pendingArrow = node;
            inlineCall = null;
        }
        if (kind === "Catch") pendingCatch = node;
        if (kind === "Block" || kind === "For") {
            const owner = bindings.declarationAt(next - 1);
            if (pendingCatch !== null && !locals.enter(syntax, owner, pendingCatch, bindings, reports, pendingCatch)) return null;
            if (!locals.enter(syntax, owner, node, bindings, reports, arrow ?? pendingCatch ?? node)) return null;
            pendingCatch = null;
            rows.resolutions.append(syntax.fileCount() + rows.blocks.count());
            rows.owners.append(next - 1);
            rows.blocks.append(position);
            continue;
        }
        if (kind === "OriginMap" && !bindings.originTerm(node)) {
            if (!reports.report(Finding.simple("SIG08", syntax.span(node)))) return null;
            const end = syntax.subtreeEnd(node);
            if (!reports.admitWork("binding", end - position, syntax.span(node))) return null;
            for (let term = position; term < end; term += 1) rows.originTerms.insert(term, 0, position);
        }
        if (bindings.originTerm(node)) {
            rows.resolutions.append(0);
            continue;
        }
        if (kind === "This" && arrows.count() !== 0) {
            const definition = syntax.definition(next - 1);
            if ((syntax.kind(definition) === "Method" || syntax.kind(definition) === "Constructor")
                && !rows.captures.record(syntax, arrows, node, definition, reports)) return null;
        }
        if (kind === "Parameter") {
            const owner = bindings.declarationAt(next - 1);
            const name = syntax.child(node, 0);
            const binder = bindings.staticParameter(owner, syntax.nameId(name));
            if (binder !== null && binder.owner.index() === owner.index()
                && !reports.report(Finding.duplicate(syntax.span(name), syntax.span(syntax.child(binder.binder, 0))))) return null;
        }
        if (kind === "OperatorBase" && !bindOperator(syntax, bindings, rows,
            bindings.declarationAt(next - 1), node, reports)) return null;
        if (kind === "DecoratorName") {
            const value = bindings.moduleValue(node);
            const name = syntax.nameId(node);
            const target = syntax.kind(syntax.definition(next - 1));
            if (value !== "Absence" && ((value !== null && value.kind === "ReferenceDecorator" && target === "Class")
                || ((value !== null && (value.kind === "DropDecorator" || value.kind === "FinishDecorator")) && target === "Method"))) {
                rows.decorators.insert(next - 1, 0, value.position);
            } else if (!bindings.broken(name, false)) {
                const origin = value === "Absence" ? null : value !== null && value.kind === "Family" ? bindings.nameNode(value.first)
                    : value !== null && (value.kind === "Constructor" || value.kind === "Constant") ? bindings.nameNode(value.owner) : symbols.importedType(name);
                if (!reports.report(Finding.invalidDecorator(syntax.span(node), syntax.spelling(node),
                    origin === null ? null : syntax.span(origin)))) return null;
            }
        }
        if (kind === "Call" && syntax.typeArguments(node) !== null) {
            const head = syntax.ungroup(syntax.child(node, 0));
            if (syntax.kind(head) === "ValueName" || (syntax.kind(head) === "Member"
                && syntax.kind(syntax.ungroup(syntax.child(head, 0))) === "ValueName")) pendingCall = node;
        }
        let factory = false;
        if (kind === "TypeArguments" && pendingCall !== null) {
            const owner = bindings.declarationAt(next - 1);
            const value = bindings.callTarget(owner, pendingCall);
            if (value !== "Absence" && value !== null && value.kind === "PatternOperation") {
                patternCall = pendingCall;
                patternEnd = syntax.subtreeEnd(node);
            }
            factory = value === null && syntax.childCount(node) === 1 && bindings.finFactory(owner, pendingCall) !== null;
            pendingCall = null;
        }
        if (kind === "TypeArguments" && position >= patternEnd) {
            const owner = bindings.declarationAt(next - 1);
            if (factory) bindExtent(syntax, bindings, rows, locals, owner, node);
            else bindInputs(syntax, bindings, rows, locals, owner, node, null);
        }
        if (position < patternEnd && patternCall !== null) {
            if (kind === "TypeApplication") {
                for (let slot: uint32 = 1; slot < syntax.childCount(node); slot += 1) {
                    let argument = syntax.child(node, slot);
                    while (syntax.kind(argument) === "GroupedType") argument = syntax.child(argument, 0);
                    if (syntax.kind(argument) === "TypeName" && syntax.spelling(argument) === "_") {
                        rows.wildcards.insert(argument.index(), 0, patternCall.index());
                    }
                }
            } else if ((kind === "TypeName" || kind === "TypeHead") && syntax.spelling(node) === "_") {
                if (bindings.wildcardOwner(node) === null && !reports.report(Finding.simple("SIG10", syntax.span(node)))) return null;
                rows.resolutions.append(0);
                continue;
            }
        }
        if (kind === "TypeName" || kind === "TypeHead") {
            const name = syntax.nameId(node);
            const declaration = next - 1;
            let target = bindings.variable(declaration, name) ?? symbols.type(name);
            if (target === 0 && !symbols.broken(name, false) && closure.core.prelude) {
                const core = typeRole(closure.core.lookup("Core", syntax.spelling(node)));
                if (core !== null) target = core.position + 1;
            }
            rows.resolutions.append(target);
            if (target === 0 && !symbols.broken(name, false)) {
                if (rows.inputBinders.lookup(position, 0) !== null) missing.append(node);
                else if (bindings.inputSource(node) === null && !reports.report(Finding.missingType(syntax.span(node), syntax.spelling(node)))) return null;
            }
            if (kind === "TypeHead" && target !== 0 && position > 0) {
                const application = new NodeId(position - 1);
                const role = bindings.typeBinding(node);
                if (syntax.kind(application) !== "TypeApplication") continue;
                if ((role !== null && (role.kind === "BorrowAccess" || role.kind === "MutableAccess" || role.kind === "OriginContract")) && syntax.childCount(application) >= 3) {
                    const first = syntax.child(application, 2).index();
                    const end = syntax.subtreeEnd(application);
                    if (!reports.admitWork("binding", end - first, syntax.span(application))) return null;
                    for (let term = first; term < end; term += 1) rows.originTerms.insert(term, 0, application.index());
                }
                if (role !== null && role.kind === "Source" && role.position === null) {
                    const parameters = syntax.typeParameters(role.site);
                    if (parameters !== null) bindInputs(syntax, bindings, rows, locals, bindings.declarationAt(declaration), application, parameters);
                } else if (role !== null && role.kind === "Collection"
                    && syntax.childCount(application) === role.arity() + 1) {
                    bindExtent(syntax, bindings, rows, locals, bindings.declarationAt(declaration), application);
                }
            }
        } else if (kind === "ValueName" || kind === "ConstructorName") {
            rows.resolutions.append(locals.resolve(syntax.nameId(node).index()));
            if (kind === "ValueName" && arrows.count() !== 0) {
                const owner = bindings.declarationAt(next - 1);
                const value = bindings.expressionValue(syntax, owner, node);
                if (value !== null && value !== "Absence") {
                    const root = value.kind === "Local" ? value.declaration
                        : value.kind === "Parameter" ? syntax.parameter(bindings.definition(owner), value.slot) : null;
                    if (root !== null && !rows.captures.record(syntax, arrows, node, root, reports)) return null;
                }
            }
            if (kind === "ConstructorName") {
                const owner = bindings.declarationAt(next - 1);
                const binding = bindings.expressionValue(syntax, owner, node);
                if (binding !== "Absence" && binding !== null && binding.kind === "Constructor") {
                    const parameters = syntax.typeParameters(bindings.definition(binding.owner));
                    if (parameters !== null) bindInputs(syntax, bindings, rows, locals, owner, new NodeId(position - 1), parameters);
                } else if (binding !== "Absence" && binding !== null && binding.kind === "Collection") {
                    const application = new NodeId(position - 1);
                    if (syntax.childCount(application) === binding.arity() + 1) {
                        bindExtent(syntax, bindings, rows, locals, owner, application);
                    }
                }
            }
        } else {
            rows.resolutions.append(0);
        }
        if (kind !== "Arrow" && kind !== "Function" && kind !== "ExternalFunction" && kind !== "Constructor" && kind !== "FunctionType" && kind !== "Method" && kind !== "StaticMethod" && kind !== "Requirement") continue;
        for (let slot: uint32 = 0; slot < syntax.parameterCount(node); slot += 1) {
            const binding = syntax.child(syntax.parameter(node, slot), 0);
            const previous = rows.parameters.insert(position, syntax.nameId(binding).index(), slot);
            if (previous !== null && kind !== "Arrow") {
                const first = syntax.child(syntax.parameter(node, previous), 0);
                if (!reports.report(Finding.duplicate(syntax.span(binding), syntax.span(first)))) return null;
            }
        }
    }
    for (let index: uint32 = 0; index < missing.count(); index += 1) {
        const node = missing.at(index);
        if (bindings.staticInput(node) === null && !reports.report(Finding.missingType(syntax.span(node), syntax.spelling(node)))) return null;
    }
    return bindings;
}
