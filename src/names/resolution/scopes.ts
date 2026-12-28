import type { Item } from "../../source/items.js";
import { Member } from "../../syntax/nodes/expression.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { IdList } from "../../base/identity/list.js";
import { Finding } from "../../diagnostics/finding.js";
import { issueATTR01, issueATTR02, issueCONST03 } from "../../diagnostics/codes.js";
import { Id } from "../../base/identity/id.js";
import { chargeBinding } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, invalidRange, is, move, type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import { constructorNameRole, decoratorNameRole, operatorBaseName, valueNameRole } from "../../syntax/tokens/leaves.js";
import type { ParsedFile } from "../../syntax/events/file.js";
import type { NameId, Node, NodeId, NodeList } from "../../syntax/nodes/node.js";
import { ComputedFunction, Contract, ModuleConstant, Routine } from "../../syntax/nodes/declaration.js";
import type { SlotOperator } from "../../syntax/tokens/operators.js";
import { Identifier } from "../../syntax/nodes/production.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { ambientValue, missingValue } from "../modules/ambient-names.js";
import type { CaptureUse } from "../declarations/captures.js";
import type { Closure } from "../bindings/closure.js";
import { astName, referenceName } from "../declarations/ast-source.js";
import type { CoreDeclaration } from "../declarations/core.js";
import { type Declaration, type DeclarationId, beside, exported, nameId, spelling } from "../declarations/declaration.js";
import { hasParts } from "../declarations/destructuring.js";
import { stateLanguage } from "../declarations/language.js";
import { parameters, takesRest, typeParameterCount } from "../bindings/inputs.js";
import { Links, MissingMember } from "../modules/links.js";
import { Declarations, type OperatorGroup } from "../bindings/members.js";
import { Resolution } from "../modules/resolution.js";
import { Resolver } from "./resolve-names.js";
import { BinderValue, ConstantValue, DeclaredType, Family, NamespaceValue, TypeBinder, firstSource, type InputSource, type StaticInput, type TypeBinding, type TypeTarget, type ValueBinding } from "../declarations/symbol.js";
import type { SourceText } from "../../platform/text.js";
import type { UnitSource } from "../../source/project.js";

export class Bindings {
    private providers: PairIndex;
    private dependent: PairIndex;
    private pairs: PairIndex;
    private uses: IdList<Node>;
    private tree: Syntax;
    private declared: Declarations;
    private rows: Resolution;
    private readonly symbols: Links;

    constructor(syntax: owned<Syntax>, declared: owned<Declarations>, rows: owned<Resolution>, symbols: owned<Links>) {
        this.providers = new PairIndex();
        this.dependent = new PairIndex();
        this.uses = new IdList<Node>();
        this.tree = move(syntax);
        this.declared = move(declared);
        this.rows = move(rows);
        this.symbols = move(symbols);
        this.pairs = new PairIndex();
        // Exports take precedence over names that only occur within a signature.
        for (let form = this.tree.modules; form < this.tree.formEnd(); form += 1) this.pairTypes(form, true);
        for (let form = this.tree.modules; form < this.tree.formEnd(); form += 1) this.pairTypes(form, false);
    }

    // One bijection for signatures, values and AST order. A re-export keeps the declaration that the link resolved.
    private pairTypes(this: mut<Bindings>, form: uint32, visible: boolean): void {
        const file = this.tree.file(form);
        const other = this.tree.file(this.tree.inForce(form));
        for (let word: uint32 = 0; word < file.parsed.rows.words.count(); word += 1) {
            const own = new Id<string>(file.nameBase + word);
            const type = visible ? this.exportedType(own) : this.localType(own);
            if (!is<DeclaredType>(type) || !this.tree.outlined(type.site) || this.counterpart(type.owner) !== null) continue;
            const name = other.findName(file.parsed.rows.words.key(word));
            if (name === null) continue;
            const target = visible ? this.exportedType(name) : this.localType(name);
            if (!is<DeclaredType>(target)) continue;
            if (this.pairs.insert(target.owner.position, 1, type.owner.position) === null) {
                this.pairs.insert(type.owner.position, 0, target.owner.position);
            }
        }
    }

    counterpart(form: DeclarationId): DeclarationId | null {
        const position = this.pairs.lookup(form.position, 0);
        return position === null ? null : new Id<Declaration>(position);
    }

    // The common name fixes the package and logical module used to order two classes.
    orderingName(id: DeclarationId): NodeId {
        const form = this.pairs.lookup(id.position, 1);
        return this.nameNode(form === null ? id : new Id<Declaration>(form));
    }

    // A dependent constant has no value independent of its enclosing class application.
    associated(id: DeclarationId): DeclarationId | null {
        return this.dependent.lookup(id.position, 0) === null ? null : this.parent(id);
    }

    memberAt(site: NodeId): DeclarationId | null {
        const index = this.dependent.lookup(site.position, 1);
        return index === null ? null : this.declarationAt(index);
    }

    // Intern a selected path from its constant and successive field names. Only the final selection is a demand.
    memberSite(node: NodeId): NodeId | null {
        const position = this.dependent.lookup(node.position, 2);
        return position === null ? null : new Id<Node>(position);
    }

    private selection(this: mut<Bindings>, paths: mut<PairIndex>, root: DeclarationId, use: NodeId): void {
        let site = use;
        let identity = this.definition(root).position;
        while (site.position !== 0) {
            const parent = new Id<Node>(site.position - 1);
            const data = this.tree.production(parent);
            if (!is<Member>(data) || !data.receiver.of(parent).same(site)) break;
            const key = nameId(this.tree, data.name.of(parent));
            identity = paths.insert(identity, key.position, parent.position) ?? parent.position;
            site = parent;
        }
        this.uses.append(site);
        this.dependent.insert(site.position, 1, root.position);
        this.dependent.insert(site.position, 2, identity);
    }

    memberUses(): borrow<IdList<Node>> { return this.uses; }

    hasAssociated(): boolean { return this.dependent.count() !== 0; }

    // Index the uses first. Forward references and chains then take one visit per edge.
    associate(this: mut<Bindings>, reports: mut<Reports>): boolean {
        let candidates = false;
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            const id = this.declarationAt(i);
            if (!is<ModuleConstant>(this.tree.production(this.definition(id)))) continue;
            const parent = this.parent(id);
            if (parent !== null && this.typeCount(parent) !== 0) {
                candidates = true;
                break;
            }
        }
        if (!candidates) return true;
        let paths = new PairIndex();
        let users = new PairIndex();
        let counts = new Uint32Vector(this.count());
        counts.extend(this.count());
        let pending = new IdList<Declaration>();
        for (let i: uint32 = 0; i < this.tree.count(); i += 1) {
            const site = new Id<Node>(i);
            const value = this.reads(site) ? this.value(site) : this.inputSource(site);
            if (is<ConstantValue>(value)) {
                if (this.parent(value.owner) === null) continue;
                const number = counts.at(value.owner.position);
                users.insert(value.owner.position, number, i);
                counts.replace(value.owner.position, number + 1);
            }
            if (!is<BinderValue>(value) && !is<TypeBinder>(this.typeTarget(site))) continue;
            const owner = this.ownerOf(site);
            if (owner !== null && is<ModuleConstant>(this.tree.production(this.definition(owner)))
                && this.dependent.insert(owner.position, 0, 0) === null) pending.append(owner);
        }
        for (let index: uint32 = 0; index < pending.count(); index += 1) {
            const constant = pending.at(index);
            const definition = this.definition(constant);
            this.dependent.insert(definition.position, 1, constant.position);
            const parent = this.parent(constant);
            if (parent === null) continue;
            for (let j: uint32 = 0; ; j += 1) {
                const use = users.lookup(constant.position, j);
                if (use === null) break;
                const site = new Id<Node>(use);
                this.selection(paths, constant, site);
                const owner = this.ownerOf(site);
                if (owner === null) continue;
                this.rows.required.insert(owner.position, 0, 0);
                const outer = this.parent(owner);
                const data = this.tree.production(this.definition(owner));
                const local = outer !== null && outer.same(parent);
                if (local && is<ModuleConstant>(data)) {
                    if (this.dependent.insert(owner.position, 0, 0) === null) pending.append(owner);
                } else if (!owner.same(parent) && (!local || beside(data))) {
                    this.noOwner(site, constant, reports);
                }
            }
        }
        return !reports.stopped();
    }

    private noOwner(site: NodeId, constant: DeclarationId, reports: mut<Reports>): void {
        const note = "This constant needs the static arguments of its class.";
        reports.report(Finding.hinted(issueCONST03, this.tree.span(site), this.tree.span(this.nameNode(constant)), note));
    }

    // Adds a text of `code`, which sees the names of the file `home` and these type parameters. A name without a meaning has a
    // finding.
    append(this: mut<Bindings>, file: owned<ParsedFile>, home: uint32, binders: NodeList, reports: mut<Reports>): DeclarationId {
        const node = this.tree.count();
        const id = new Id<Declaration>(this.count());
        this.tree.append(move(file), home);
        this.declared.append(this.tree);
        const definition = this.tree.definition(id.position);
        const data = this.tree.production(definition);
        if (!is<ComputedFunction>(data)) throw new Error("Expected the arrow of a text");
        if (data.names !== null) this.rows.inputs.surround(this.tree, data.names.of(definition), data.own, binders);
        let resolver = new Resolver(this.tree, this.declared, this.symbols, this.rows, reports);
        resolver.late(node, id.position);
        if (this.hasAssociated()) {
            for (let i = node; i < this.tree.count(); i += 1) {
                const site = new Id<Node>(i);
                const value = this.reads(site) ? this.value(site) : this.inputSource(site);
                if (is<ConstantValue>(value) && this.associated(value.owner) !== null) this.noOwner(site, value.owner, reports);
            }
        }
        return id;
    }

    // Whether a name has a meaning in this file: one that it declares or imports, or one of the language.
    knows(file: uint32, label: string): boolean {
        const name = this.tree.file(file).findName(label);
        const own = name !== null && (this.symbols.broken(name, false) || this.symbols.type(this.declared.heads, name) !== null
            || this.symbols.value(this.declared.heads, name, false) !== null || this.symbols.importedType(name) !== null);
        return own || label === "string" || this.symbols.ambient(this.tree, this.declared.heads, file, label, false) !== null;
    }

    // Whether a name leads to `ast` of the language, also under another name.
    isAst(value: ValueBinding | null): boolean {
        const owner = firstSource(value);
        return owner !== null && this.ofLanguage(owner) && spelling(this.tree, this.nameNode(owner)) === astName;
    }

    // The unit of the next text of `code` in the file `home`.
    nextText(this: mut<Bindings>, home: uint32, text: SourceText): UnitSource { return this.tree.nextText(home, text); }

    // The source declaration and its named inputs have already been resolved.
    attach(this: mut<Bindings>, id: DeclarationId, item: owned<Item>, reference: NodeId | null): boolean {
        const index = this.tree.items.count();
        const site = this.definition(id);
        if (this.tree.items.placed(site.position) !== null || !this.tree.items.add(move(item))) return false;
        if (reference !== null) this.providers.insert(id.position, 0, reference.position);
        return this.tree.items.place(site.position, index);
    }

    hasReferences(): boolean { return this.providers.count() !== 0; }
    importedValue(site: NodeId): ValueBinding | null { return this.symbols.importedValue(nameId(this.tree, site)); }
    nativeReference(id: DeclarationId): NodeId | null {
        const site = this.providers.lookup(id.position, 0);
        return site === null ? null : new Id<Node>(site);
    }

    provide(this: mut<Bindings>, id: DeclarationId, source: DeclarationId): void {
        this.providers.insert(id.position, 1, source.position);
    }

    provider(id: DeclarationId): DeclarationId | null {
        const source = this.providers.lookup(id.position, 1);
        return source === null ? null : new Id<Declaration>(source);
    }

    syntax(): borrow<Syntax> { return this.tree; }

    captureCount(arrow: NodeId): uint32 { return this.rows.captures.count(arrow); }

    capture(arrow: NodeId, index: uint32): CaptureUse { return this.rows.captures.at(arrow, index); }

    // A directive stands between declarations and has only the scope of its module.
    private atModule(site: NodeId): ValueBinding | null {
        const data = this.tree.production(site);
        if (!is<Identifier>(data)) return null;
        const name = this.tree.nameId(site, data);
        const value = this.symbols.value(this.declared.heads, name, false);
        if (value !== null || this.symbols.broken(name, false) || this.symbols.importedType(name) !== null) return value;
        return ambientValue(this.tree, this.symbols, this.declared.heads, site);
    }

    attributeValue(site: NodeId): ValueBinding | null {
        const data = this.tree.production(site);
        if (!is<Member>(data)) return this.atModule(site);
        const space = this.atModule(data.receiver.of(site));
        if (!is<NamespaceValue>(space) || space.typeOnly) return null;
        const name = spelling(this.tree, data.name.of(site));
        const found = this.symbols.member(this.tree, this.declared.heads, space.module, name);
        return found === null || is<MissingMember>(found) ? null : found.value;
    }

    family(name: NameId): Family | null {
        const value = this.symbols.value(this.declared.heads, name, false);
        return is<Family>(value) ? value : null;
    }

    overload(family: Family, position: uint32): DeclarationId {
        return this.declared.heads.families.at(family, position);
    }

    // Source order in the declaring scope, before any filtering by visibility or use.
    overloadPosition(id: DeclarationId): uint32 {
        const operator = this.operatorMethod(id);
        const family = operator !== null ? operator.family
            : this.parent(id) !== null ? this.siblings(id) : this.family(nameId(this.tree, this.nameNode(id)));
        if (family !== null) {
            for (let i: uint32 = 0; i < family.count(); i += 1) {
                if (this.overload(family, i).same(id)) return i;
            }
        }
        throw new Error("Missing declaration in overload family");
    }

    exportedValue(name: NameId): ValueBinding | null {
        return this.symbols.value(this.declared.heads, name, true);
    }

    // Whether another module can call the function by a name, also by one that a list gives it.
    exportsFunction(id: DeclarationId): boolean {
        const group = this.family(nameId(this.tree, this.nameNode(id)));
        return exported(this.tree, this.definition(id)) || (group !== null && this.symbols.exportsFamily(group.first));
    }

    // Whether other packages may see the name. A member needs its class for it.
    visible(id: DeclarationId): boolean {
        const node = this.definition(id);
        const parent = this.parent(id);
        if (parent !== null) {
            const data = this.tree.production(node);
            return is<Contract>(this.tree.production(this.definition(parent))) && this.visible(parent)
                && !(is<Routine>(data) && data.modifiers.restricted) && !(is<ModuleConstant>(data) && data.restricted);
        }
        const type = this.exportedType(nameId(this.tree, this.nameNode(id)));
        return this.exportsFunction(id) || (is<DeclaredType>(type) && type.owner.same(id));
    }

    // `Indexed` of the language, if a name of the program leads there.
    indexed(): DeclarationId | null {
        const type = this.declared.heads.indexed;
        return type === null ? null : type.owner;
    }

    // The class of the language that names a type. A project whose names lead to `code` has it.
    typeReference(): DeclarationId {
        const found = this.declared.heads.language(this.tree, referenceName);
        const type = found === null ? null : found.type;
        if (!is<DeclaredType>(type)) throw new Error("Missing source of the language");
        return type.owner;
    }

    exportedType(name: NameId): TypeTarget | null { return this.symbols.exportedType(this.tree, this.declared.heads, name); }

    // What the name means for a type inside of its file.
    localType(name: NameId): TypeTarget | null { return this.symbols.type(this.declared.heads, name); }
    importedType(name: NameId): NodeId | null { return this.symbols.importedType(name); }

    exportSite(name: NameId): NodeId | null { return this.symbols.exportSite(this.tree, this.declared.heads, name); }
    exportValueSite(name: NameId): NodeId | null { return this.symbols.exportValueSite(name); }

    count(): uint32 { return this.declared.rows.count(); }

    // Only positions of the allocated declaration table can become ids, including in a computed text.
    declarationAt(position: uint32): DeclarationId {
        if (position >= this.count()) invalidRange("Invalid declaration");
        return new Id<Declaration>(position);
    }

    declaration(id: DeclarationId): Declaration { return this.declared.rows.at(id); }

    definition(id: DeclarationId): NodeId { return this.declaration(id).definition; }
    nameNode(id: DeclarationId): NodeId { return this.declaration(id).name; }
    extent(id: DeclarationId): uint32 { return this.declaration(id).end; }
    parent(id: DeclarationId): DeclarationId | null { return this.declaration(id).parent; }

    // The declaration of the pattern with this name of a module. The declaration itself if it is no such name.
    whole(id: DeclarationId): DeclarationId {
        const position = this.tree.patternOf(this.definition(id));
        return position === null ? id : new Id<Declaration>(position);
    }

    // Whether the declaration is a pattern of a module. Its names follow it.
    isPattern(id: DeclarationId): boolean { return hasParts(this.tree, this.nameNode(id)); }

    fieldCount(owner: DeclarationId): uint32 { return this.declared.members.fieldCount(owner); }

    fieldAt(owner: DeclarationId, slot: uint32): DeclarationId { return this.declared.members.field(owner, slot); }

    fieldPosition(owner: DeclarationId, field: DeclarationId): uint32 {
        return this.declared.members.position(owner, field);
    }

    initializer(owner: DeclarationId): DeclarationId | null { return this.declared.members.initializer(owner); }

    // The members that share the name of this one.
    siblings(id: DeclarationId): Family { return this.declared.members.family(id); }

    // Those of them that are not private. Null if all are.
    openSiblings(id: DeclarationId): Family | null { return this.declared.members.openFamily(this.tree, id); }

    instanceMember(owner: DeclarationId, site: NodeId): DeclarationId | null {
        return this.declared.members.lookup(this.tree, owner, site, false);
    }

    staticMember(owner: DeclarationId, site: NodeId): DeclarationId | null {
        return this.declared.members.lookup(this.tree, owner, site, true);
    }

    ownerOf(node: NodeId): DeclarationId | null { return this.rows.owners.at(node); }

    wildcardOwner(site: NodeId): NodeId | null { return this.rows.inputs.wildcard(site); }

    staticBound(binder: NodeId): NodeId | null { return this.rows.inputs.staticBound(this.tree, binder); }
    inputLocal(site: NodeId): boolean { return this.rows.inputs.caller(site) !== null; }
    inputCaller(site: NodeId): NodeId | null { return this.rows.inputs.caller(site); }
    hasInputCandidates(): boolean { return this.rows.inputs.hasCandidates(); }
    beforeExtent(end: uint32): uint32 | null { return this.rows.inputs.before(end); }
    // A long qualified name in a type is a path of selections. Its root can also be a module constant.
    selectedConstant(site: NodeId): DeclarationId | null {
        let node = site;
        while (!this.reads(node)) {
            const form = this.tree.production(node);
            if (!is<Member>(form)) return null;
            node = form.receiver.of(node);
        }
        const value = this.value(node);
        return is<ConstantValue>(value) ? value.owner : null;
    }

    computedExtent(site: NodeId): boolean { return this.rows.inputs.computed(site); }
    extentArgument(site: NodeId): boolean { return this.rows.inputs.extent(site); }
    staticInput(site: NodeId): StaticInput | null { return this.rows.inputs.staticInput(this.tree, site); }
    inputSource(site: NodeId): InputSource | null { return this.rows.inputs.source(this.tree, site); }
    originTerm(site: NodeId): boolean { return this.rows.inputs.origins.lookup(site.position, 0) !== null; }

    // The position in the signature. Null also for an `ast` parameter, which nothing can borrow from.
    originParameter(signature: NodeId, name: NodeId): uint32 | null {
        const slot = this.rows.inputs.parameters.lookup(signature.position, nameId(this.tree, name).position);
        if (slot === null) return null;
        const list = parameters(this.tree, signature);
        if (list !== null && this.quoted(this.tree.child(signature, list.first + slot))) return null;
        return this.rows.quoted.signed(this.tree, signature, slot);
    }

    // Whether it is an `ast` parameter. The signature does not have it.
    quoted(parameter: NodeId): boolean { return this.rows.quoted.position(parameter) !== null; }
    // Whether no function of the program has an `ast` parameter.
    quotesNothing(): boolean { return this.rows.quoted.none(); }
    quotedCount(id: DeclarationId): uint32 { return this.rows.quoted.count(this.definition(id)); }

    // The parameter that a position of the signature stands for, among all that are written.
    writtenSlot(id: DeclarationId, position: uint32): uint32 {
        return this.rows.quoted.written(this.tree, this.definition(id), position, false);
    }

    // The position in the signature, or null for an `ast` parameter.
    signedSlot(id: DeclarationId, slot: uint32): uint32 | null {
        const definition = this.definition(id);
        const list = parameters(this.tree, definition);
        if (list === null || (slot < list.count && this.quoted(this.tree.child(definition, list.first + slot)))) return null;
        return this.rows.quoted.signed(this.tree, definition, slot);
    }

    quotedSlot(id: DeclarationId, position: uint32): uint32 {
        return this.rows.quoted.written(this.tree, this.definition(id), position, true);
    }

    // The position in the signature of the input for the remaining arguments, or null.
    restSlot(id: DeclarationId): uint32 | null {
        const definition = this.definition(id);
        const list = parameters(this.tree, definition);
        return list === null || !takesRest(this.tree, definition) ? null : list.count - 1 - this.quotedCount(id);
    }

    // The node of the parameter at a position of the signature. `node` is a declared function, an arrow or a function type.
    inputNode(node: NodeId, position: uint32): NodeId {
        const list = parameters(this.tree, node);
        if (list === null) throw new Error("Expected a function");
        return this.tree.child(node, list.first + this.rows.quoted.written(this.tree, node, position, false));
    }

    // The type parameters of the declaration itself.
    typeCount(id: DeclarationId): uint32 { return typeParameterCount(this.tree, this.definition(id)); }

    // Whether only a call makes a body of it: it has a type parameter or an `ast` parameter.
    template(definition: NodeId): boolean {
        return typeParameterCount(this.tree, definition) !== 0 || this.rows.quoted.count(definition) !== 0;
    }

    // `FunctionAst` of the language, if a name of the program leads to that source.
    quotedClass(): DeclarationId | null {
        const type = this.declared.heads.arrow;
        return type === null ? null : type.owner;
    }

    // Whether the source of the language declares it.
    ofLanguage(id: DeclarationId): boolean {
        const file = this.tree.language();
        return file !== null && id.position >= this.tree.firstDefinition(file) && id.position < this.tree.firstDefinition(file + 1);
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

    operatorMethod(id: DeclarationId): OperatorGroup | null { return this.rows.operators.method(id); }

    operatorFamily(owner: DeclarationId, operator: SlotOperator): Family | null {
        return this.rows.operators.family(owner, operator);
    }

    hasReferenceDecorator(id: DeclarationId): boolean {
        const binding = this.decorator(id);
        return binding !== null && binding.isReferenceDecorator();
    }

    hasFinishDecorator(id: DeclarationId): boolean {
        const binding = this.decorator(id);
        return binding !== null && binding.isFinishDecorator();
    }

    hasDropDecorator(id: DeclarationId): boolean {
        const binding = this.decorator(id);
        return binding !== null && binding.isDropDecorator();
    }

    decorator(id: DeclarationId): CoreDeclaration | null { return this.rows.decorators.at(id); }

    indexFactory(call: NodeId): CoreDeclaration | null { return this.rows.indexFactory(this.tree, call); }

    // Whether a name of the program leads to `code`.
    makes(): boolean { return this.rows.makes; }

    hasRequests(id: DeclarationId): boolean { return this.rows.required.lookup(id.position, 0) !== null; }

    callTarget(call: NodeId): ValueBinding | null { return this.rows.callTarget(this.tree, call); }

    // Whether the node is a name for a value: `read`, or `n.read` with a module `n`.
    named(node: NodeId): boolean { return is<Identifier>(this.tree.production(node)) || this.pointed(node); }

    // Whether the node reads a value by its name.
    reads(node: NodeId): boolean {
        const data = this.tree.production(node);
        return is<Identifier>(data) ? data.role.same(valueNameRole) || this.pointed(node) : this.pointed(node);
    }

    pointed(node: NodeId): boolean { return this.rows.pointed.lookup(node.position, 0) !== null; }

    // A qualified read has a row for the whole member. All other queries require an identifier in a value role.
    value(node: NodeId): ValueBinding | null {
        if (this.pointed(node)) return this.rows.values.at(node);
        const data = this.tree.production(node);
        if (!is<Identifier>(data) || (!data.role.same(valueNameRole) && !data.role.same(constructorNameRole)
            && !data.role.same(operatorBaseName) && !data.role.same(decoratorNameRole))) {
            throw new Error("Expected value name");
        }
        return this.rows.values.at(node);
    }

    requireValue(node: NodeId, reports: mut<Reports>): ValueBinding | null {
        const value = this.value(node);
        if (is<CoreDeclaration>(value) && (value.isDirective() || value.marker() !== null)) {
            reports.report(Finding.plain(value.isDirective() ? issueATTR01 : issueATTR02, this.tree.span(node), null));
            return null;
        }
        if (is<Family>(value)) {
            const slot = this.tree.items.placed(this.definition(value.first).position);
            if (slot !== null && this.tree.items.at(slot).marker()) {
                reports.report(Finding.plain(issueATTR02, this.tree.span(node), null));
                return null;
            }
        }
        // The finding about a name behind a module is there already.
        if (value === null && !this.pointed(node)) return missingValue(this.tree, this.symbols, this.declared.heads, node, reports);
        return value;
    }

    expressionValue(owner: DeclarationId, node: NodeId): ValueBinding | null {
        const actual = this.ownerOf(node);
        if (actual === null || !actual.same(owner)) throw new Error("Value outside declaration");
        return this.value(node);
    }
}

export function bindProject(syntax: owned<Syntax>, closure: mut<Closure>, reports: mut<Reports>): Bindings | null {
    if (reports.stopped() || !syntax.admitPass(chargeBinding, reports)) return null;
    let tree = move(syntax);
    let declared = new Declarations(tree, closure.takeCore());
    if (!declared.collect(tree, reports)) return null;
    const symbols = Links.bind(tree, closure, declared.heads, reports);
    if (symbols === null) return null;
    let rows = new Resolution(tree);
    let resolver = new Resolver(tree, declared, symbols, rows, reports);
    if (!resolver.run()) return null;
    if (rows.language !== null) stateLanguage(tree);
    else if (tree.language() !== null) {
        tree.withdraw();
        declared.withdraw(tree.definitionCount());
    }
    let bindings = new Bindings(move(tree), move(declared), move(rows), move(symbols));
    return bindings.associate(reports) ? move(bindings) : null;
}
