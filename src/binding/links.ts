import type { SyntaxFile } from "../syntax/file.js";
import { legacyDefinitionName, legacyIsExported, legacyKind, legacyNameId, legacySpelling, formClass,
    formExportList, formExternalFunction, formFunction, formImport, formModuleConstant, formModulePath,
    formTypeExport, formTypeImport, formTypeLink } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { issueBIND01, issueLINK03, issueLINK04, issueLINK05 } from "../diagnostics/codes.js";
import { type StandardModule } from "../names/standard.js";
import { CoreCatalog, type CoreDeclaration, typeRole, valueRole } from "../model/core.js";
import { type DeclarationId, type DeclarationDomain } from "../base/ids.js";
import { type NameId, type NodeId, type Node } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { is, move, Error, invalidRange, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import { type Closure, type Destination, type ModuleTarget } from "../names/closure.js";
import { Components } from "../names/components.js";

export class TypeBinding implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly site: NodeId;
    readonly position: uint32 | null;

    constructor(owner: DeclarationId, site: NodeId, position: uint32 | null) {
        this.owner = owner;
        this.site = site;
        this.position = position;
    }
}

export class Family implements ImplicitlyCopyable {
    readonly first: DeclarationId;
    private readonly tail: uint32 | null;
    private readonly width: uint32;

    private constructor(first: DeclarationId, tail: uint32 | null, width: uint32) {
        this.first = first;
        this.tail = tail;
        this.width = width;
    }

    static single(first: DeclarationId): Family { return new Family(first, null, 1); }

    count(): uint32 { return this.width; }

    at(tails: List<Uint32Vector> | null, position: uint32): DeclarationId {
        if (position === 0) return this.first;
        if (tails === null || this.tail === null || position >= this.width) invalidRange("Invalid overload");
        return new Id<DeclarationDomain>(rowAt(tails, this.tail).at(position - 1));
    }

    extend(tails: mut<List<Uint32Vector>>, id: DeclarationId, maximum: uint32): Family {
        const slot = this.tail ?? rowCount(tails);
        if (this.tail === null) appendRow(tails, new Uint32Vector(maximum));
        let members = editRow(tails, slot);
        if (members.count() !== this.width - 1 || this.width >= maximum) throw new Error("Invalid overload extension");
        members.append(id.position);
        return new Family(this.first, slot, this.width + 1);
    }
}

export class ValueBinding implements ImplicitlyCopyable {
    private readonly role: uint32;
    private readonly index: uint32;
    readonly family: Family | null;

    private constructor(role: uint32, index: uint32, family: Family | null) {
        this.role = role;
        this.index = index;
        this.family = family;
    }

    static functions(family: Family): ValueBinding { return new ValueBinding(0, family.first.position, family); }
    static classValue(owner: DeclarationId): ValueBinding { return new ValueBinding(1, owner.position, null); }
    static moduleConstant(owner: DeclarationId): ValueBinding { return new ValueBinding(2, owner.position, null); }
    static standard(value: CoreDeclaration): ValueBinding { return new ValueBinding(3, value.id.position, null); }
    static absent(): ValueBinding { return new ValueBinding(4, 0, null); }
    static localValue(site: NodeId): ValueBinding { return new ValueBinding(5, site.position, null); }
    static parameter(slot: uint32): ValueBinding { return new ValueBinding(6, slot, null); }
    static staticParameter(site: NodeId): ValueBinding { return new ValueBinding(7, site.position, null); }

    firstSource(): DeclarationId | null { return this.role <= 2 ? new Id<DeclarationDomain>(this.index) : null; }
    classOwner(): DeclarationId | null { return this.role === 1 ? new Id<DeclarationDomain>(this.index) : null; }
    constant(): DeclarationId | null { return this.role === 2 ? new Id<DeclarationDomain>(this.index) : null; }
    corePosition(): uint32 | null { return this.role === 3 ? this.index : null; }
    absence(): boolean { return this.role === 4; }
    local(): NodeId | null { return this.role === 5 ? new Id<Node>(this.index) : null; }
    slot(): uint32 | null { return this.role === 6 ? this.index : null; }
    binder(): NodeId | null { return this.role === 7 ? new Id<Node>(this.index) : null; }
}

function firstSource(value: ValueBinding | null): DeclarationId | null {
    return value === null ? null : value.firstSource();
}

export class Heads {
    readonly core: CoreCatalog;
    private types: List<TypeBinding>;
    private typeNames: Uint32Vector;
    private values: Uint32Vector;
    private sourceValues: List<ValueBinding>;
    private tails: List<Uint32Vector> | null;
    private published: List<ValueBinding | null>;

    constructor(syntax: Syntax, prelude: boolean) {
        this.types = createList<TypeBinding>();
        this.sourceValues = createList<ValueBinding>();
        this.tails = null;
        this.published = createList<ValueBinding | null>();
        this.core = new CoreCatalog(prelude);
        this.typeNames = new Uint32Vector(syntax.nameCount());
        this.values = new Uint32Vector(syntax.nameCount());
        for (let position: uint32 = 0; position < syntax.nameCount(); position += 1) {
            this.typeNames.append(0);
            this.values.append(0);
        }
    }

    namedType(name: NameId): uint32 { return this.typeNames.at(name.position); }

    declareNamedType(this: mut<Heads>, name: NameId, binding: TypeBinding): TypeBinding | null {
        const previous = this.namedType(name);
        if (previous !== 0) return this.sourceType(previous);
        const code = this.declareType(binding);
        this.typeNames.replace(name.position, code);
        return null;
    }

    declareType(this: mut<Heads>, value: TypeBinding): uint32 {
        const prefix = this.core.count();
        if (rowCount(this.types) >= 0xffff_ffff - prefix) invalidRange("Type binding capacity exceeded");
        appendRow(this.types, value);
        return prefix + rowCount(this.types);
    }

    coreType(code: uint32): CoreDeclaration | null {
        if (code === 0 || code > this.core.count()) return null;
        const role = typeRole(this.core.at(code - 1));
        if (role === null) throw new Error("Value-only compiler operation");
        return role;
    }

    sourceAt(code: uint32): TypeBinding | null {
        return code <= this.core.count() ? null : this.sourceType(code);
    }

    sourceType(code: uint32): TypeBinding {
        const prefix = this.core.count();
        if (code <= prefix) throw new Error("Expected source type");
        return rowAt(this.types, code - prefix - 1);
    }

    intrinsic(module: StandardModule, name: string): Targets | null {
        const binding = this.core.lookup(module, name);
        if (binding === null) return null;
        const value = valueRole(binding);
        return new Targets(typeRole(binding) === null ? 0 : binding.id.position + 1, value === null ? null : ValueBinding.standard(value));
    }

    declare(this: mut<Heads>, syntax: Syntax, name: NameId, id: DeclarationId): DeclarationId | null {
        const row = this.values.at(name.position);
        const head = legacyKind(syntax, syntax.definition(id.position));
        if (row === 0) {
            appendRow(this.sourceValues, head.same(formClass) ? ValueBinding.classValue(id)
                : head.same(formModuleConstant) ? ValueBinding.moduleConstant(id) : ValueBinding.functions(Family.single(id)));
            this.values.replace(name.position, rowCount(this.sourceValues));
        } else {
            const prior: ValueBinding = rowAt(this.sourceValues, row - 1);
            const family = prior.family;
            if (family === null) return prior.firstSource();
            if (!head.same(formFunction) && !head.same(formExternalFunction)) return family.first;
            const extended = this.extend(family, id, syntax.definitionCount());
            replaceRow<ValueBinding>(this.sourceValues, row - 1, ValueBinding.functions(extended));
        }
        return null;
    }

    overload(family: Family, position: uint32): DeclarationId {
        return family.at(this.tails, position);
    }

    extend(this: mut<Heads>, family: Family, id: DeclarationId, maximum: uint32): Family {
        if (this.tails === null) this.tails = createList<Uint32Vector>();
        return family.extend(this.tails, id, maximum);
    }

    private visible(this: mut<Heads>, syntax: Syntax, value: ValueBinding): ValueBinding | null {
        const family = value.family;
        if (family === null) {
            const owner = value.firstSource();
            if (owner === null) throw new Error("Missing declaration for source value");
            return legacyIsExported(syntax, syntax.definition(owner.position)) ? value : null;
        }
        let count: uint32 = 0;
        for (let slot: uint32 = 0; slot < family.count(); slot += 1) {
            if (legacyIsExported(syntax, syntax.definition(this.overload(family, slot).position))) count += 1;
        }
        if (count === 0) return null;
        if (count === family.count()) return value;
        let subset: Family | null = null;
        for (let slot: uint32 = 0; slot < family.count(); slot += 1) {
            const id = this.overload(family, slot);
            if (!legacyIsExported(syntax, syntax.definition(id.position))) continue;
            subset = subset === null ? Family.single(id) : this.extend(subset, id, syntax.definitionCount());
        }
        if (subset === null) throw new Error("Missing exported overload");
        return ValueBinding.functions(subset);
    }

    close(this: mut<Heads>, syntax: Syntax): void {
        for (let row: uint32 = 0; row < rowCount(this.sourceValues); row += 1) {
            const value: ValueBinding = rowAt(this.sourceValues, row);
            const exported = this.visible(syntax, value);
            appendRow(this.published, exported);
        }
    }

    value(name: NameId, external: boolean): ValueBinding | null {
        const row = this.values.at(name.position);
        if (row === 0) return null;
        return external ? rowAt(this.published, row - 1) : rowAt(this.sourceValues, row - 1);
    }

    direct(syntax: Syntax, name: NameId, external: boolean): Targets {
        let type = this.typeNames.at(name.position);
        if (external && type !== 0 && !legacyIsExported(syntax, this.sourceType(type).site)) type = 0;
        return new Targets(type, this.value(name, external));
    }

    definition(syntax: Syntax, targets: Targets): NodeId | null {
        if (targets.type !== 0) return this.sourceType(targets.type).site;
        const first = firstSource(targets.value);
        return first === null ? null : syntax.definition(first.position);
    }
}

class Targets implements ImplicitlyCopyable {
    readonly type: uint32;
    readonly value: ValueBinding | null;

    constructor(type: uint32, value: ValueBinding | null) {
        this.type = type;
        this.value = value;
    }
}

export class NamedLink implements ImplicitlyCopyable {
    readonly module: Destination;
    readonly type: uint32;
    readonly value: ValueBinding | null;

    constructor(module: Destination, type: uint32, value: ValueBinding | null) {
        if (type === 0 && value === null) throw new Error("Empty named binding");
        this.module = module;
        this.type = type;
        this.value = value;
    }
}

class Edge implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly requested: NodeId;
    readonly bound: NodeId;
    readonly source: ModuleTarget;
    readonly external: boolean;
    readonly typeOnly: boolean;
    readonly key: NameId | null;

    constructor(syntax: Syntax, node: NodeId, source: ModuleTarget, external: boolean, typeOnly: boolean) {
        this.node = node;
        this.requested = syntax.child(node, 0);
        this.bound = syntax.child(node, syntax.childCount(node) - 1);
        this.source = source;
        this.external = external;
        this.typeOnly = typeOnly;
        this.key = source === null || is<StandardModule>(source) ? null
            : syntax.file(source.position).findName(legacySpelling(syntax, this.requested));
    }
}

class Group {
    private pending: List<Edge> | null;
    answer: Targets;
    private next: uint32 | null;
    failed: boolean;
    typeSite: NodeId | null;
    valueSite: NodeId | null;

    add(this: mut<Group>, edge: Edge): void {
        if (this.pending === null || this.next !== null) throw new Error("Late named binding");
        appendRow(this.pending, edge);
    }

    waiting(): boolean { return this.next === null; }
    resolving(): boolean { return this.pending !== null && this.next !== null; }

    begin(this: mut<Group>): void {
        if (this.next !== null) throw new Error("Repeated named binding");
        this.next = 0;
    }

    first(): NodeId {
        if (this.pending === null) throw new Error("Finished binding");
        return rowAt(this.pending, 0).bound;
    }

    current(): Edge | null {
        if (this.pending === null || this.next === null) throw new Error("Inactive named binding");
        return this.next === rowCount(this.pending) ? null : rowAt(this.pending, this.next);
    }

    advance(this: mut<Group>): void {
        if (this.next === null || this.pending === null || this.next >= rowCount(this.pending)) throw new Error("Missing named binding");
        this.next += 1;
    }

    finish(this: mut<Group>): void {
        if (this.current() !== null) throw new Error("Unresolved named binding");
        this.pending = null;
    }

    constructor(syntax: Syntax, heads: Heads, answer: Targets) {
        this.pending = createList<Edge>();
        this.failed = false;
        this.next = null;
        this.answer = answer;
        this.typeSite = answer.type === 0 ? null : legacyDefinitionName(syntax, heads.sourceType(answer.type).site);
        const first = firstSource(answer.value);
        this.valueSite = first === null ? null : legacyDefinitionName(syntax, syntax.definition(first.position));
    }
}

export class Links {
    private index: PairIndex;
    private groups: List<Group>;
    private sites: PairIndex;
    private resolved: List<NamedLink>;

    private constructor() {
        this.index = new PairIndex();
        this.groups = createList<Group>();
        this.sites = new PairIndex();
        this.resolved = createList<NamedLink>();
    }

    static bind(syntax: Syntax, closure: Closure, heads: Heads, reports: mut<Reports>): Links | null {
        let links = new Links();
        const order = new Components(syntax, closure);
        for (let component: uint32 = 0; component < order.count(); component += 1) {
            const start = rowCount(links.groups);
            for (let index = order.start(component); index < order.end(component); index += 1) {
                links.collect(syntax, closure, heads, order.file(index));
            }
            const end = rowCount(links.groups);
            if (start === end) continue;
            let stack = new Uint32Vector(end - start);
            for (let position = start; position < end; position += 1) {
                if (rowAt(links.groups, position).waiting() && !links.resolve(syntax, heads, position, stack, reports)) return null;
            }
        }
        return move(links);
    }

    private group(name: NameId, external: boolean): uint32 | null {
        return this.index.lookup(name.position, external ? 1 : 0);
    }

    private collect(this: mut<Links>, syntax: Syntax, closure: Closure, heads: Heads, position: uint32): void {
        const file = syntax.file(position);
        const root = file.root();
        let path: uint32 = 0;
        for (let index: uint32 = 0; index < syntax.childCount(root); index += 1) {
            const item = syntax.child(root, index);
            const kind = legacyKind(syntax, item);
            if (!kind.same(formImport) && !kind.same(formTypeImport) && !kind.same(formExportList) && !kind.same(formTypeExport)) continue;
            const exporting = kind.same(formExportList) || kind.same(formTypeExport);
            const typed = kind.same(formTypeImport) || kind.same(formTypeExport);
            const count = syntax.childCount(item);
            const remote = legacyKind(syntax, syntax.child(item, count - 1)).same(formModulePath);
            const source: ModuleTarget = remote ? closure.target(position, path) : new Id<SyntaxFile>(position);
            if (remote) path += 1;
            const end = remote ? count - 1 : count;
            for (let slot: uint32 = 0; slot < end; slot += 1) {
                const node = syntax.child(item, slot);
                const edge = new Edge(syntax, node, source, remote, typed || legacyKind(syntax, node).same(formTypeLink));
                const name = legacyNameId(syntax, edge.bound);
                const next = rowCount(this.groups);
                const previous = this.index.insert(name.position, exporting ? 1 : 0, next);
                if (previous === null) appendRow(this.groups, new Group(syntax, heads, heads.direct(syntax, name, exporting)));
                editRow(this.groups, previous ?? next).add(edge);
            }
        }
        if (path !== file.parsed.pathCount()) throw new Error("Missing module edge");
    }

    private resolve(this: mut<Links>, syntax: Syntax, heads: Heads, start: uint32, stack: mut<Uint32Vector>, reports: mut<Reports>): boolean {
        editRow(this.groups, start).begin();
        stack.append(start);
        while (stack.count() !== 0) {
            const position = stack.at(stack.count() - 1);
            const edge = rowAt(this.groups, position).current();
            if (edge === null) {
                editRow(this.groups, position).finish();
                stack.pop();
                continue;
            }
            const target = edge.key === null ? null : this.group(edge.key, edge.external);
            if (target !== null && rowAt(this.groups, target).waiting()) {
                editRow(this.groups, target).begin();
                stack.append(target);
                continue;
            }
            editRow(this.groups, position).advance();
            if (edge.source === null || (target !== null && rowAt(this.groups, target).failed)) {
                editRow(this.groups, position).failed = true;
                continue;
            }
            if (target !== null && rowAt(this.groups, target).resolving()) {
                const first = rowAt(this.groups, target).first();
                const issue = Finding.named(issueLINK04, syntax.span(edge.requested),
                    legacySpelling(syntax, edge.requested), syntax.span(first));
                if (!reports.report(move(issue))) return false;
                editRow(this.groups, position).failed = true;
                continue;
            }
            const source = edge.source;
            const answer = is<StandardModule>(source)
                ? heads.intrinsic(source, legacySpelling(syntax, edge.requested))
                : target !== null ? rowAt(this.groups, target).answer
                : edge.key === null ? null : heads.direct(syntax, edge.key, edge.external);
            if (!this.join(syntax, heads, position, edge, edge.source, answer, reports)) return false;
        }
        return true;
    }

    private join(this: mut<Links>, syntax: Syntax, heads: Heads, position: uint32, edge: Edge,
        source: Destination, available: Targets | null, reports: mut<Reports>): boolean {
        let group = editRow(this.groups, position);
        if (available === null || (available.type === 0 && available.value === null)) {
            group.failed = true;
            if (!is<StandardModule>(source) && !syntax.file(source.position).parsed.complete()) return true;
            const hidden = edge.key === null ? null : heads.definition(syntax, heads.direct(syntax, edge.key, false));
            const related = hidden === null ? null : syntax.span(legacyDefinitionName(syntax, hidden));
            return reports.report(Finding.named(issueLINK03, syntax.span(edge.requested),
                legacySpelling(syntax, edge.requested), related));
        }
        if (edge.typeOnly && available.type === 0) {
            group.failed = true;
            const original = firstSource(available.value);
            return reports.report(Finding.named(issueLINK05, syntax.span(edge.requested),
                legacySpelling(syntax, edge.requested), original === null ? null : syntax.span(legacyDefinitionName(syntax, syntax.definition(original.position)))));
        }
        const type = available.type;
        const value = edge.typeOnly ? null : available.value;
        const prior = type !== 0 && group.typeSite !== null ? group.typeSite : value !== null ? group.valueSite : null;
        if (prior !== null) {
            group.failed = true;
            return reports.report(Finding.plain(issueBIND01, syntax.span(edge.bound), syntax.span(prior)));
        }
        if (type !== 0) group.typeSite = edge.bound;
        if (value !== null) group.valueSite = edge.bound;
        group.answer = new Targets(type === 0 ? group.answer.type : type, value ?? group.answer.value);
        this.sites.insert(edge.node.position, 0, rowCount(this.resolved));
        appendRow(this.resolved, new NamedLink(source, type, value));
        return true;
    }

    link(node: NodeId): NamedLink | null {
        const index = this.sites.lookup(node.position, 0);
        return index === null ? null : rowAt(this.resolved, index);
    }

    broken(name: NameId, external: boolean): boolean {
        const position = this.group(name, external);
        return position !== null && rowAt(this.groups, position).failed;
    }

    type(heads: Heads, name: NameId): uint32 {
        const position = this.group(name, false);
        return position === null ? heads.namedType(name) : rowAt(this.groups, position).answer.type;
    }

    value(heads: Heads, name: NameId, external: boolean): ValueBinding | null {
        const position = this.group(name, external);
        return position === null ? heads.value(name, external) : rowAt(this.groups, position).answer.value;
    }

    importedType(name: NameId): NodeId | null {
        const position = this.group(name, false);
        return position === null ? null : rowAt(this.groups, position).typeSite;
    }
}
