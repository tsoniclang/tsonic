import { NodeList } from "../model/id-lists.js";
import { unreachable, type Collection, type CoreCatalog, type CoreDecorator, type DecoratorKind, type CoreType, typeRole, valueRole } from "../model/core.js";
import { DeclarationId, type NameId, NodeId, ScopeId } from "../model/ids.js";
import { operatorKey, type SlotOperator } from "../model/operators.js";
import { Finding, type Reports } from "../model/issues.js";
import { Error, invalidRange, isUint32, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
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
        this.syntax = syntax;
        this.names = new Uint32Vector(count);
        this.blocks = new Uint32Vector(syntax.count());
        this.owners = new Uint32Vector(syntax.count());
        this.heads = new Heads(syntax, prelude);
        this.resolutions = new Uint32Vector(syntax.count());
    }
}

export class Bindings {
    private rows: BindingRows;
    private readonly symbols: Links;

    private constructor(rows: owned<BindingRows>, symbols: owned<Links>) {
        this.rows = rows;
        this.symbols = symbols;
    }

    core(): borrow<CoreCatalog> { return this.rows.heads.core; }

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
        const value = this.symbols.value(this.rows.heads, name, false);
        return value !== null && value.kind === "Family" ? value : null;
    }

    overload(family: Family, position: uint32): DeclarationId {
        return this.rows.heads.overload(family, position);
    }

    exportedValue(name: NameId): Family | null {
        const value = this.symbols.value(this.rows.heads, name, true);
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

    instanceMember(owner: DeclarationId, site: NodeId): DeclarationId | null {
        return this.lookupMember(owner, site, this.rows.members);
    }

    staticMember(owner: DeclarationId, site: NodeId): DeclarationId | null {
        return this.lookupMember(owner, site, this.rows.staticMembers);
    }

    private lookupMember(owner: DeclarationId, site: NodeId, members: PairIndex): DeclarationId | null {
        const syntax = this.rows.syntax;
        const destination = syntax.fileOf(this.definition(owner));
        const name = syntax.fileOf(site).position === destination.position
            ? syntax.nameId(site) : destination.findName(syntax.spelling(site));
        if (name === null) return null;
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
        return syntax.kind(name) === "ValueName" ? this.expressionValue(owner, name) : null;
    }

    finFactory(owner: DeclarationId, call: NodeId): Collection | null {
        const syntax = this.rows.syntax;
        const member = syntax.ungroup(syntax.child(call, 0));
        if (syntax.kind(member) !== "Member" || syntax.spelling(syntax.child(member, 1)) !== "from") return null;
        const base = syntax.ungroup(syntax.child(member, 0));
        if (syntax.kind(base) !== "ValueName") return null;
        const value = this.expressionValue(owner, base);
        return value !== "Absence" && value !== null && value.kind === "Collection" && value.name === "Fin" ? value : null;
    }

    expressionValue(owner: DeclarationId, node: NodeId): ValueBinding | null {
        const syntax = this.rows.syntax;
        const definition = this.definition(owner);
        if (syntax.kind(definition) !== "ModuleConstant") return this.value(this.blockScope(owner), node);
        if ((syntax.kind(node) !== "ValueName" && syntax.kind(node) !== "ConstructorName")
            || node.index() < syntax.constantValue(definition).index() || node.index() >= this.extent(owner)) {
            throw new Error("Expected value in this initializer");
        }
        const row = this.rows.resolutions.at(node.index());
        return row === 0 ? this.moduleValue(node) : new Local(new NodeId(row - 1));
    }

    value(scope: ScopeId, node: NodeId): ValueBinding | null {
        const syntax = this.rows.syntax;
        const owner = this.ownerOf(scope);
        if (owner === null || (syntax.kind(node) !== "ValueName" && syntax.kind(node) !== "ConstructorName")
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
        const value = this.symbols.value(this.rows.heads, name, false);
        if (value !== null) return value;
        if (this.broken(name, false) || this.symbols.importedType(name) !== null) return null;
        const text = syntax.spelling(node);
        if (text === "undefined") return "Absence";
        const core = this.core().prelude ? this.core().lookup("Core", text) : null;
        return valueRole(core);
    }

    exported(id: DeclarationId): boolean {
        return this.rows.syntax.isExported(this.definition(id));
    }

    static resolve(syntax: Syntax, rows: owned<BindingRows>, symbols: owned<Links>, reports: mut<Reports>): Bindings | null {
        let owner = new Bindings(rows, symbols);
        return owner.resolveNames(syntax, reports) ? owner : null;
    }

    private bindOperator(this: mut<Bindings>, syntax: Syntax, method: DeclarationId,
        base: NodeId, reports: mut<Reports>): boolean {
        const table = this.moduleValue(base);
        const name = this.nameNode(method);
        const owner = this.parent(method);
        if (owner === null) throw new Error("Operator outside a class");
        if (table === null) {
            this.missingValue(base, reports);
            return !reports.stopped();
        }
        if (table === "Absence" || table.kind !== "OperatorTable") {
            const original = table === "Absence" ? null : table.kind === "Constructor" || table.kind === "Constant" ? this.nameNode(table.owner)
                : table.kind === "Family" ? this.nameNode(table.first) : null;
            return reports.report(Finding.operator("OP01", syntax.span(base), original === null ? null : syntax.span(original)));
        }
        const slot = operatorKey(syntax.spelling(name));
        if (slot === null) return reports.report(Finding.operator("OP01", syntax.span(name), syntax.span(base)));
        const next = rowCount(this.rows.operatorGroups);
        const known = this.rows.operators.insert(owner.index(), operatorPosition(slot), next);
        if (known === null) appendRow(this.rows.operatorGroups, new OperatorGroup(table.position, slot, method));
        else {
            const extended = this.rows.heads.extend(rowAt(this.rows.operatorGroups, known).family, method, syntax.definitionCount());
            editRow(this.rows.operatorGroups, known).family = extended;
        }
        this.rows.operatorMethods.insert(method.index(), 0, known ?? next);
        return true;
    }

    private bindInput(this: mut<Bindings>, syntax: Syntax, locals: LexicalNames,
        owner: DeclarationId, site: NodeId, binder: NodeId | null): void {
        if (syntax.kind(site) !== "TypeName" || this.wildcardOwner(site) !== null) return;
        if (binder !== null && syntax.childCount(binder) !== 2) return;
        const name = syntax.nameId(site);
        const local = locals.resolve(name.index());
        const slot = this.signaturePosition(owner, name);
        let source: InputSource;
        if (local !== 0) source = new Local(new NodeId(local - 1));
        else if (slot !== null) source = new Parameter(slot);
        else {
            const variable = this.variable(owner.index(), name);
            if (variable !== null) {
                const binding = this.rows.heads.sourceType(variable);
                if (syntax.childCount(binding.site) === 2 && syntax.constraintHead(syntax.child(binding.site, 1)).index() >= this.rows.resolutions.count()) return;
                if (this.staticParameter(owner, name) !== null) return;
            }
            const value = this.moduleValue(site);
            if (value === "Absence" || value === null || value.kind !== "Constant") return;
            source = value;
        }
        if (binder !== null) this.rows.inputBinders.insert(site.index(), 0, binder.index());
        this.rows.inputs.insert(site.index(), 0, rowCount(this.rows.sources));
        appendRow(this.rows.sources, source);
    }

    private bindExtent(this: mut<Bindings>, syntax: Syntax, locals: LexicalNames,
        owner: DeclarationId, list: NodeId): void {
        const site = syntax.child(list, syntax.childCount(list) - 1);
        this.rows.inputBinders.insert(site.index(), 1, 0);
        this.bindInput(syntax, locals, owner, site, null);
    }

    private bindInputs(this: mut<Bindings>, syntax: Syntax, locals: LexicalNames,
        owner: DeclarationId, list: NodeId, parameters: NodeId | null): void {
        const offset: uint32 = parameters === null ? 0 : 1;
        if (parameters !== null && syntax.childCount(list) !== syntax.childCount(parameters) + offset) return;
        for (let index: uint32 = offset; index < syntax.childCount(list); index += 1) {
            const binder = parameters === null ? null : syntax.child(parameters, index - offset);
            this.bindInput(syntax, locals, owner, syntax.child(list, index), binder);
        }
    }

    private resolveNames(this: mut<Bindings>, syntax: Syntax, reports: mut<Reports>): boolean {
        let locals = new LexicalNames(syntax.nameCount());
        let arrows = new NodeList();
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
                if (list !== null && !bindParameters(syntax, this.rows, new DeclarationId(next), list, reports)) return false;
                next += 1;
            }
            locals.leave(position);
            while (arrows.count() !== 0 && syntax.subtreeEnd(arrows.at(arrows.count() - 1)) <= position) arrows.pop();
            const arrow = pendingArrow !== null && syntax.arrowBody(pendingArrow).index() === position ? pendingArrow : null;
            if (arrow !== null) {
                if (!locals.enter(syntax, this.declarationAt(next - 1), arrow, this, reports, arrow)) return false;
                arrows.append(arrow);
                pendingArrow = null;
            }
            if (kind === "Call" && syntax.argumentCount(node) === 1 && syntax.typeArguments(node) === null
                && syntax.kind(syntax.ungroup(syntax.child(node, 0))) === "ValueName"
                && syntax.kind(syntax.ungroup(syntax.argument(node, 0))) === "Arrow") inlineCall = node;
            if (kind === "Arrow") {
                const target = inlineCall === null ? null : this.callTarget(this.declarationAt(next - 1), inlineCall);
                if (target === "Absence" || target === null || target.kind !== "UnsafeOperation" || syntax.parameterCount(node) !== 0) pendingArrow = node;
                inlineCall = null;
            }
            if (kind === "Catch") pendingCatch = node;
            if (kind === "Block" || kind === "For") {
                const owner = this.declarationAt(next - 1);
                if (pendingCatch !== null && !locals.enter(syntax, owner, pendingCatch, this, reports, pendingCatch)) return false;
                if (!locals.enter(syntax, owner, node, this, reports, arrow ?? pendingCatch ?? node)) return false;
                pendingCatch = null;
                this.rows.resolutions.append(syntax.fileCount() + this.rows.blocks.count());
                this.rows.owners.append(next - 1);
                this.rows.blocks.append(position);
                continue;
            }
            if (kind === "OriginMap" && !this.originTerm(node)) {
                if (!reports.report(Finding.simple("SIG08", syntax.span(node)))) return false;
                const end = syntax.subtreeEnd(node);
                if (!reports.admitWork("binding", end - position, syntax.span(node))) return false;
                for (let term = position; term < end; term += 1) this.rows.originTerms.insert(term, 0, position);
            }
            if (this.originTerm(node)) {
                this.rows.resolutions.append(0);
                continue;
            }
            if (kind === "This" && arrows.count() !== 0) {
                const definition = syntax.definition(next - 1);
                if ((syntax.kind(definition) === "Method" || syntax.kind(definition) === "Constructor")
                    && !this.rows.captures.record(syntax, arrows, node, definition, reports)) return false;
            }
            if (kind === "Parameter") {
                const owner = this.declarationAt(next - 1);
                const name = syntax.child(node, 0);
                const binder = this.staticParameter(owner, syntax.nameId(name));
                if (binder !== null && binder.owner.index() === owner.index()
                    && !reports.report(Finding.duplicate(syntax.span(name), syntax.span(syntax.child(binder.binder, 0))))) return false;
            }
            if (kind === "OperatorBase" && !this.bindOperator(syntax,
                this.declarationAt(next - 1), node, reports)) return false;
            if (kind === "DecoratorName") {
                const value = this.moduleValue(node);
                const name = syntax.nameId(node);
                const target = syntax.kind(syntax.definition(next - 1));
                if (value !== "Absence" && ((value !== null && value.kind === "ReferenceDecorator" && target === "Class")
                    || ((value !== null && (value.kind === "DropDecorator" || value.kind === "FinishDecorator")) && target === "Method"))) {
                    this.rows.decorators.insert(next - 1, 0, value.position);
                } else if (!this.broken(name, false)) {
                    const origin = value === "Absence" ? null : value !== null && value.kind === "Family" ? this.nameNode(value.first)
                        : value !== null && (value.kind === "Constructor" || value.kind === "Constant") ? this.nameNode(value.owner) : this.symbols.importedType(name);
                    if (!reports.report(Finding.invalidDecorator(syntax.span(node), syntax.spelling(node),
                        origin === null ? null : syntax.span(origin)))) return false;
                }
            }
            if (kind === "Call" && syntax.typeArguments(node) !== null) {
                const head = syntax.ungroup(syntax.child(node, 0));
                if (syntax.kind(head) === "ValueName" || (syntax.kind(head) === "Member"
                    && syntax.kind(syntax.ungroup(syntax.child(head, 0))) === "ValueName")) pendingCall = node;
            }
            let factory = false;
            if (kind === "TypeArguments" && pendingCall !== null) {
                const owner = this.declarationAt(next - 1);
                const value = this.callTarget(owner, pendingCall);
                if (value !== "Absence" && value !== null && value.kind === "PatternOperation") {
                    patternCall = pendingCall;
                    patternEnd = syntax.subtreeEnd(node);
                }
                factory = value === null && syntax.childCount(node) === 1 && this.finFactory(owner, pendingCall) !== null;
                pendingCall = null;
            }
            if (kind === "TypeArguments" && position >= patternEnd) {
                const owner = this.declarationAt(next - 1);
                if (factory) this.bindExtent(syntax, locals, owner, node);
                else this.bindInputs(syntax, locals, owner, node, null);
            }
            if (position < patternEnd && patternCall !== null) {
                if (kind === "TypeApplication") {
                    for (let slot: uint32 = 1; slot < syntax.childCount(node); slot += 1) {
                        let argument = syntax.child(node, slot);
                        while (syntax.kind(argument) === "GroupedType") argument = syntax.child(argument, 0);
                        if (syntax.kind(argument) === "TypeName" && syntax.spelling(argument) === "_") {
                            this.rows.wildcards.insert(argument.index(), 0, patternCall.index());
                        }
                    }
                } else if ((kind === "TypeName" || kind === "TypeHead") && syntax.spelling(node) === "_") {
                    if (this.wildcardOwner(node) === null && !reports.report(Finding.simple("SIG10", syntax.span(node)))) return false;
                    this.rows.resolutions.append(0);
                    continue;
                }
            }
            if (kind === "TypeName" || kind === "TypeHead") {
                const name = syntax.nameId(node);
                const declaration = next - 1;
                let target = this.variable(declaration, name) ?? this.symbols.type(this.rows.heads, name);
                if (target === 0 && !this.symbols.broken(name, false) && this.core().prelude) {
                    const core = typeRole(this.core().lookup("Core", syntax.spelling(node)));
                    if (core !== null) target = core.position + 1;
                }
                this.rows.resolutions.append(target);
                if (target === 0 && !this.symbols.broken(name, false)) {
                    if (this.rows.inputBinders.lookup(position, 0) !== null) missing.append(node);
                    else if (this.inputSource(node) === null && !reports.report(Finding.missingType(syntax.span(node), syntax.spelling(node)))) return false;
                }
                if (kind === "TypeHead" && target !== 0 && position > 0) {
                    const application = new NodeId(position - 1);
                    const role = this.typeBinding(node);
                    if (syntax.kind(application) !== "TypeApplication") continue;
                    if ((role !== null && (role.kind === "BorrowAccess" || role.kind === "MutableAccess" || role.kind === "OriginContract")) && syntax.childCount(application) >= 3) {
                        const first = syntax.child(application, 2).index();
                        const end = syntax.subtreeEnd(application);
                        if (!reports.admitWork("binding", end - first, syntax.span(application))) return false;
                        for (let term = first; term < end; term += 1) this.rows.originTerms.insert(term, 0, application.index());
                    }
                    if (role !== null && role.kind === "Source" && role.position === null) {
                        const parameters = syntax.typeParameters(role.site);
                        if (parameters !== null) this.bindInputs(syntax, locals, this.declarationAt(declaration), application, parameters);
                    } else if (role !== null && role.kind === "Collection"
                        && syntax.childCount(application) === role.arity() + 1) {
                        this.bindExtent(syntax, locals, this.declarationAt(declaration), application);
                    }
                }
            } else if (kind === "ValueName" || kind === "ConstructorName") {
                this.rows.resolutions.append(locals.resolve(syntax.nameId(node).index()));
                if (kind === "ValueName" && arrows.count() !== 0) {
                    const owner = this.declarationAt(next - 1);
                    const value = this.expressionValue(owner, node);
                    if (value !== null && value !== "Absence") {
                        const root = value.kind === "Local" ? value.declaration
                            : value.kind === "Parameter" ? syntax.parameter(this.definition(owner), value.slot) : null;
                        if (root !== null && !this.rows.captures.record(syntax, arrows, node, root, reports)) return false;
                    }
                }
                if (kind === "ConstructorName") {
                    const owner = this.declarationAt(next - 1);
                    const binding = this.expressionValue(owner, node);
                    if (binding !== "Absence" && binding !== null && binding.kind === "Constructor") {
                        const parameters = syntax.typeParameters(this.definition(binding.owner));
                        if (parameters !== null) this.bindInputs(syntax, locals, owner, new NodeId(position - 1), parameters);
                    } else if (binding !== "Absence" && binding !== null && binding.kind === "Collection") {
                        const application = new NodeId(position - 1);
                        if (syntax.childCount(application) === binding.arity() + 1) {
                            this.bindExtent(syntax, locals, owner, application);
                        }
                    }
                }
            } else {
                this.rows.resolutions.append(0);
            }
            if (kind !== "Arrow" && kind !== "Function" && kind !== "ExternalFunction" && kind !== "Constructor" && kind !== "FunctionType" && kind !== "Method" && kind !== "StaticMethod" && kind !== "Requirement") continue;
            for (let slot: uint32 = 0; slot < syntax.parameterCount(node); slot += 1) {
                const binding = syntax.child(syntax.parameter(node, slot), 0);
                const previous = this.rows.parameters.insert(position, syntax.nameId(binding).index(), slot);
                if (previous !== null && kind !== "Arrow") {
                    const first = syntax.child(syntax.parameter(node, previous), 0);
                    if (!reports.report(Finding.duplicate(syntax.span(binding), syntax.span(first)))) return false;
                }
            }
        }
        for (let index: uint32 = 0; index < missing.count(); index += 1) {
            const node = missing.at(index);
            if (this.staticInput(node) === null && !reports.report(Finding.missingType(syntax.span(node), syntax.spelling(node)))) return false;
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
        if (parent !== null) {
            if (syntax.operatorKey(definition) !== null) continue;
            const slot = kind === "Constructor" ? 0 : syntax.nameId(name).index() + 1;
            const previous = kind === "StaticMethod" ? rows.staticMembers.insert(parent, slot, position)
                : rows.members.insert(parent, slot, position);
            if (previous !== null) {
                const first = syntax.definitionName(syntax.definition(previous));
                if (!reports.report(Finding.duplicate(syntax.span(name), syntax.span(first)))) return false;
            }
            if (kind === "Field") continue;
        }
        if (kind === "TypeAlias" || kind === "Interface" || kind === "Class") {
            const previous = rows.heads.declareNamedType(syntax.nameId(name), new TypeBinding(id, definition, null));
            if (previous !== null) {
                const first = syntax.definitionName(previous.site);
                if (!reports.report(Finding.duplicate(syntax.span(name), syntax.span(first)))) return false;
                continue;
            }
            if (kind !== "Class") continue;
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

export function bindProject(closure: Closure, prelude: boolean, reports: mut<Reports>): Bindings | null {
    if (reports.stopped()) return null;
    const syntax = closure.syntax;
    if (!syntax.admitPass("binding", reports)) return null;
    let rows = new BindingRows(syntax, prelude);
    if (!heads(syntax, rows, reports)) return null;
    const symbols = Links.bind(closure, rows.heads, reports);
    if (symbols === null) return null;
    return Bindings.resolve(syntax, rows, symbols, reports);
}
