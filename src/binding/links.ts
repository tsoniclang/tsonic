import { type StandardModule, CoreCatalog, type CoreDeclaration, type CoreType, type CoreValue, typeRole, valueRole } from "../model/core.js";
import { DeclarationId, type NameId, type NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { Error, invalidRange, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import type { Closure, ModuleTarget } from "./closure.js";
import { Components } from "./components.js";

export class TypeBinding implements ImplicitlyCopyable {
    readonly kind: "Source";
    readonly owner: DeclarationId;
    readonly site: NodeId;
    readonly position: uint32 | null;

    constructor(owner: DeclarationId, site: NodeId, position: uint32 | null) {
        this.kind = "Source";
        this.owner = owner;
        this.site = site;
        this.position = position;
    }
}

export class Family implements ImplicitlyCopyable {
    readonly kind: "Family";
    readonly first: DeclarationId;
    private readonly tail: uint32 | null;
    private readonly width: uint32;

    private constructor(first: DeclarationId, tail: uint32 | null, width: uint32) {
        this.kind = "Family";
        this.first = first;
        this.tail = tail;
        this.width = width;
    }

    static single(first: DeclarationId): Family { return new Family(first, null, 1); }

    count(): uint32 { return this.width; }

    at(tails: List<Uint32Vector> | null, position: uint32): DeclarationId {
        if (position === 0) return this.first;
        if (tails === null || this.tail === null || position >= this.width) invalidRange("Invalid overload");
        return new DeclarationId(rowAt(tails, this.tail).at(position - 1));
    }

    extend(tails: mut<List<Uint32Vector>>, id: DeclarationId, maximum: uint32): Family {
        const slot = this.tail ?? rowCount(tails);
        if (this.tail === null) appendRow(tails, new Uint32Vector(maximum));
        let members = editRow(tails, slot);
        if (members.count() !== this.width - 1 || this.width >= maximum) throw new Error("Invalid overload extension");
        members.append(id.index());
        return new Family(this.first, slot, this.width + 1);
    }
}

export class Constructor implements ImplicitlyCopyable {
    readonly kind: "Constructor";
    readonly owner: DeclarationId;

    constructor(owner: DeclarationId) {
        this.kind = "Constructor";
        this.owner = owner;
    }
}

export class Constant implements ImplicitlyCopyable {
    readonly kind: "Constant";
    readonly owner: DeclarationId;

    constructor(owner: DeclarationId) {
        this.kind = "Constant";
        this.owner = owner;
    }
}

type SourceValue = Family | Constructor | Constant;
export type ModuleValue = SourceValue | CoreValue;

function firstSource(value: ModuleValue | null): DeclarationId | null {
    if (value !== null && (value.kind === "Constructor" || value.kind === "Constant")) return value.owner;
    return value !== null && value.kind === "Family" ? value.first : null;
}

export class Heads {
    readonly core: CoreCatalog;
    private types: List<TypeBinding | CoreDeclaration>;
    private typeNames: Uint32Vector;
    private values: Uint32Vector;
    private sourceValues: List<SourceValue>;
    private tails: List<Uint32Vector> | null;
    private published: List<SourceValue | null>;

    constructor(syntax: Syntax, prelude: boolean) {
        this.types = createList<TypeBinding | CoreDeclaration>();
        this.sourceValues = createList<SourceValue>();
        this.tails = null;
        this.published = createList<SourceValue | null>();
        this.core = new CoreCatalog(prelude);
        for (let index: uint32 = 0; index < this.core.count(); index += 1) appendRow<TypeBinding | CoreDeclaration>(this.types, this.core.at(index));
        this.typeNames = new Uint32Vector(syntax.nameCount());
        this.values = new Uint32Vector(syntax.nameCount());
        for (let position: uint32 = 0; position < syntax.nameCount(); position += 1) {
            this.typeNames.append(0);
            this.values.append(0);
        }
    }

    namedType(name: NameId): uint32 { return this.typeNames.at(name.index()); }

    declareNamedType(this: mut<Heads>, name: NameId, binding: TypeBinding): TypeBinding | null {
        const previous = this.namedType(name);
        if (previous !== 0) return this.sourceType(previous);
        const code = this.declareType(binding);
        this.typeNames.replace(name.index(), code);
        return null;
    }

    declareType(this: mut<Heads>, value: TypeBinding): uint32 {
        appendRow<TypeBinding | CoreDeclaration>(this.types, value);
        return rowCount(this.types);
    }

    typeAt(code: uint32): TypeBinding | CoreType {
        const binding = rowAt(this.types, code - 1);
        if (binding.kind === "Source") return binding;
        const role = typeRole(binding);
        if (role === null) throw new Error("Value-only compiler operation");
        return role;
    }

    sourceType(code: uint32): TypeBinding {
        const binding = this.typeAt(code);
        if (binding.kind !== "Source") throw new Error("Expected source type");
        return binding;
    }

    intrinsic(module: StandardModule, name: string): Targets | null {
        const binding = this.core.lookup(module, name);
        if (binding === null) return null;
        return new Targets(typeRole(binding) === null ? 0 : binding.position + 1, valueRole(binding));
    }

    declare(this: mut<Heads>, syntax: Syntax, name: NameId, id: DeclarationId): DeclarationId | null {
        const row = this.values.at(name.index());
        const head = syntax.kind(syntax.definition(id.index()));
        if (row === 0) {
            appendRow(this.sourceValues, head === "Class" ? new Constructor(id)
                : head === "ModuleConstant" ? new Constant(id) : Family.single(id));
            this.values.replace(name.index(), rowCount(this.sourceValues));
        } else {
            const prior: SourceValue = rowAt(this.sourceValues, row - 1);
            if ((head !== "Function" && head !== "ExternalFunction") || prior.kind !== "Family") return firstSource(prior);
            const extended = this.extend(prior, id, syntax.definitionCount());
            replaceRow<SourceValue>(this.sourceValues, row - 1, extended);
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

    private visible(this: mut<Heads>, syntax: Syntax, family: Family): Family | null {
        let count: uint32 = 0;
        for (let slot: uint32 = 0; slot < family.count(); slot += 1) {
            if (syntax.isExported(syntax.definition(this.overload(family, slot).index()))) count += 1;
        }
        if (count === 0) return null;
        if (count === family.count()) return family;
        let subset: Family | null = null;
        for (let slot: uint32 = 0; slot < family.count(); slot += 1) {
            const id = this.overload(family, slot);
            if (!syntax.isExported(syntax.definition(id.index()))) continue;
            subset = subset === null ? Family.single(id) : this.extend(subset, id, syntax.definitionCount());
        }
        return subset;
    }

    close(this: mut<Heads>, syntax: Syntax): void {
        for (let row: uint32 = 0; row < rowCount(this.sourceValues); row += 1) {
            const value: SourceValue = rowAt(this.sourceValues, row);
            const exported = value.kind === "Family" ? this.visible(syntax, value)
                : syntax.isExported(syntax.definition(value.owner.index())) ? value : null;
            appendRow(this.published, exported);
        }
    }

    value(name: NameId, external: boolean): SourceValue | null {
        const row = this.values.at(name.index());
        if (row === 0) return null;
        return external ? rowAt(this.published, row - 1) : rowAt(this.sourceValues, row - 1);
    }

    direct(syntax: Syntax, name: NameId, external: boolean): Targets {
        let type = this.typeNames.at(name.index());
        if (external && type !== 0 && !syntax.isExported(this.sourceType(type).site)) type = 0;
        return new Targets(type, this.value(name, external));
    }

    definition(syntax: Syntax, targets: Targets): NodeId | null {
        if (targets.type !== 0) return this.sourceType(targets.type).site;
        const first = firstSource(targets.value);
        return first === null ? null : syntax.definition(first.index());
    }
}

class Targets implements ImplicitlyCopyable {
    readonly type: uint32;
    readonly value: ModuleValue | null;

    constructor(type: uint32, value: ModuleValue | null) {
        this.type = type;
        this.value = value;
    }
}

export class NamedLink implements ImplicitlyCopyable {
    readonly module: uint32 | StandardModule;
    readonly type: TypeBinding | CoreType | null;
    readonly value: ModuleValue | null;

    constructor(module: uint32 | StandardModule, type: TypeBinding | CoreType | null, value: ModuleValue | null) {
        if (type === null && value === null) throw new Error("Empty named binding");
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
        this.key = source === null || source === "Core" || source === "Collections" || source === "Resources" ? null : syntax.file(source).findName(syntax.spelling(this.requested));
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
        this.typeSite = answer.type === 0 ? null : syntax.definitionName(heads.sourceType(answer.type).site);
        const first = firstSource(answer.value);
        this.valueSite = first === null ? null : syntax.definitionName(syntax.definition(first.index()));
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

    static bind(closure: Closure, heads: Heads, reports: mut<Reports>): Links | null {
        let links = new Links();
        const order = new Components(closure);
        for (let component: uint32 = 0; component < order.count(); component += 1) {
            const start = rowCount(links.groups);
            for (let index = order.start(component); index < order.end(component); index += 1) {
                links.collect(closure, heads, order.file(index));
            }
            const end = rowCount(links.groups);
            if (start === end) continue;
            let stack = new Uint32Vector(end - start);
            for (let position = start; position < end; position += 1) {
                if (rowAt(links.groups, position).waiting() && !links.resolve(closure.syntax, heads, position, stack, reports)) return null;
            }
        }
        return links;
    }

    private group(name: NameId, external: boolean): uint32 | null {
        return this.index.lookup(name.index(), external ? 1 : 0);
    }

    private collect(this: mut<Links>, closure: Closure, heads: Heads, position: uint32): void {
        const syntax: borrow<Syntax> = closure.syntax;
        const file = syntax.file(position);
        const root = file.root();
        let path: uint32 = 0;
        for (let index: uint32 = 0; index < syntax.childCount(root); index += 1) {
            const item = syntax.child(root, index);
            const kind = syntax.kind(item);
            if (kind !== "Import" && kind !== "TypeImport" && kind !== "ExportList" && kind !== "TypeExport") continue;
            const exporting = kind === "ExportList" || kind === "TypeExport";
            const typed = kind === "TypeImport" || kind === "TypeExport";
            const count = syntax.childCount(item);
            const remote = syntax.kind(syntax.child(item, count - 1)) === "ModulePath";
            const source = remote ? closure.target(position, path) : position;
            if (remote) path += 1;
            const end = remote ? count - 1 : count;
            for (let slot: uint32 = 0; slot < end; slot += 1) {
                const node = syntax.child(item, slot);
                const edge = new Edge(syntax, node, source, remote, typed || syntax.kind(node) === "TypeLink");
                const name = syntax.nameId(edge.bound);
                const next = rowCount(this.groups);
                const previous = this.index.insert(name.index(), exporting ? 1 : 0, next);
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
                const issue = Finding.link("LINK04", syntax.span(edge.requested), syntax.spelling(edge.requested),
                    syntax.span(first));
                if (!reports.report(issue)) return false;
                editRow(this.groups, position).failed = true;
                continue;
            }
            const answer = edge.source === "Core" || edge.source === "Collections" || edge.source === "Resources"
                ? heads.intrinsic(edge.source, syntax.spelling(edge.requested))
                : target !== null ? rowAt(this.groups, target).answer
                : edge.key === null ? null : heads.direct(syntax, edge.key, edge.external);
            if (!this.join(syntax, heads, position, edge, edge.source, answer, reports)) return false;
        }
        return true;
    }

    private join(this: mut<Links>, syntax: Syntax, heads: Heads, position: uint32, edge: Edge,
        source: uint32 | StandardModule, available: Targets | null, reports: mut<Reports>): boolean {
        let group = editRow(this.groups, position);
        if (available === null || (available.type === 0 && available.value === null)) {
            group.failed = true;
            if (source !== "Core" && source !== "Collections" && source !== "Resources" && !syntax.file(source).parsed.complete()) return true;
            const hidden = edge.key === null ? null : heads.definition(syntax, heads.direct(syntax, edge.key, false));
            const related = hidden === null ? null : syntax.span(syntax.definitionName(hidden));
            return reports.report(Finding.link("LINK03", syntax.span(edge.requested), syntax.spelling(edge.requested), related));
        }
        if (edge.typeOnly && available.type === 0) {
            group.failed = true;
            const original = firstSource(available.value);
            return reports.report(Finding.link("LINK05", syntax.span(edge.requested), syntax.spelling(edge.requested),
                original === null ? null : syntax.span(syntax.definitionName(syntax.definition(original.index())))));
        }
        const type = available.type;
        const value = edge.typeOnly ? null : available.value;
        const prior = type !== 0 && group.typeSite !== null ? group.typeSite : value !== null ? group.valueSite : null;
        if (prior !== null) {
            group.failed = true;
            return reports.report(Finding.duplicate(syntax.span(edge.bound), syntax.span(prior)));
        }
        if (type !== 0) group.typeSite = edge.bound;
        if (value !== null) group.valueSite = edge.bound;
        group.answer = new Targets(type === 0 ? group.answer.type : type, value ?? group.answer.value);
        const typeTarget = type === 0 ? null : heads.typeAt(type);
        this.sites.insert(edge.node.index(), 0, rowCount(this.resolved));
        appendRow(this.resolved, new NamedLink(source, typeTarget, value));
        return true;
    }

    link(node: NodeId): NamedLink | null {
        const index = this.sites.lookup(node.index(), 0);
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

    value(heads: Heads, name: NameId, external: boolean): ModuleValue | null {
        const position = this.group(name, external);
        return position === null ? heads.value(name, external) : rowAt(this.groups, position).answer.value;
    }

    importedType(name: NameId): NodeId | null {
        const position = this.group(name, false);
        return position === null ? null : rowAt(this.groups, position).typeSite;
    }
}
