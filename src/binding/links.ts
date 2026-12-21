import { type StandardModule, type CoreCatalog, type CoreDeclaration, type CoreType, type CoreValue, typeRole, valueRole } from "../model/core.js";
import { DeclarationId, type NameId, type NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { Error, invalidRange, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../platform/stack.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import type { Closure, ModuleTarget } from "./closure.js";
import { components } from "./components.js";

export class TypeBinding {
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

export class Family {
    readonly kind: "Family";
    private readonly first: DeclarationId;
    private rest: Uint32Vector | null;

    constructor(first: DeclarationId) {
        this.kind = "Family";
        this.rest = null;
        this.first = first;
    }

    count(): uint32 { return 1 + (this.rest === null ? 0 : this.rest.count()); }

    at(position: uint32): DeclarationId {
        if (position === 0) return this.first;
        if (this.rest === null) invalidRange("Invalid overload");
        return new DeclarationId(this.rest.at(position - 1));
    }

    append(this: mut<Family>, id: DeclarationId, maximum: uint32): void {
        if (this.rest === null) this.rest = new Uint32Vector(maximum);
        this.rest.append(id.index());
    }

    visible(syntax: Syntax): Family | null {
        let count: uint32 = 0;
        for (let slot: uint32 = 0; slot < this.count(); slot += 1) {
            if (syntax.isExported(syntax.definition(this.at(slot).index()))) count += 1;
        }
        if (count === 0) return null;
        if (count === this.count()) return this;
        let subset: Family | null = null;
        for (let slot: uint32 = 0; slot < this.count(); slot += 1) {
            const id = this.at(slot);
            if (!syntax.isExported(syntax.definition(id.index()))) continue;
            if (subset === null) subset = new Family(id);
            else subset.append(id, count);
        }
        return subset;
    }
}

export class Constructor {
    readonly kind: "Constructor";
    readonly owner: DeclarationId;

    constructor(owner: DeclarationId) {
        this.kind = "Constructor";
        this.owner = owner;
    }
}

export class Constant {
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
    return value !== null && value.kind === "Family" ? value.at(0) : null;
}

export class Heads {
    readonly syntax: Syntax;
    readonly core: CoreCatalog;
    private types: List<TypeBinding | CoreDeclaration>;
    typeNames: Uint32Vector;
    private values: Uint32Vector;
    private sourceValues: List<SourceValue>;
    private published: List<SourceValue | null>;

    constructor(syntax: Syntax, core: CoreCatalog) {
        this.types = createList<TypeBinding | CoreDeclaration>();
        this.sourceValues = createList<SourceValue>();
        this.published = createList<SourceValue | null>();
        this.syntax = syntax;
        this.core = core;
        for (let index: uint32 = 0; index < core.count(); index += 1) appendRow(this.types, core.at(index));
        this.typeNames = new Uint32Vector(syntax.nameCount());
        this.values = new Uint32Vector(syntax.nameCount());
        for (let position: uint32 = 0; position < syntax.nameCount(); position += 1) {
            this.typeNames.append(0);
            this.values.append(0);
        }
    }

    declareType(this: mut<Heads>, value: TypeBinding): uint32 {
        appendRow(this.types, value);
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

    declare(this: mut<Heads>, name: NameId, id: DeclarationId): DeclarationId | null {
        const row = this.values.at(name.index());
        const head = this.syntax.kind(this.syntax.definition(id.index()));
        if (row === 0) {
            appendRow(this.sourceValues, head === "Class" ? new Constructor(id)
                : head === "ModuleConstant" ? new Constant(id) : new Family(id));
            this.values.replace(name.index(), rowCount(this.sourceValues));
        } else {
            let prior = editRow(this.sourceValues, row - 1);
            if ((head !== "Function" && head !== "ExternalFunction") || prior.kind !== "Family") return firstSource(prior);
            prior.append(id, this.syntax.definitionCount());
        }
        return null;
    }

    close(this: mut<Heads>): void {
        for (let row: uint32 = 0; row < rowCount(this.sourceValues); row += 1) {
            const value = rowAt(this.sourceValues, row);
            appendRow(this.published, value.kind === "Family" ? value.visible(this.syntax)
                : this.syntax.isExported(this.syntax.definition(value.owner.index())) ? value : null);
        }
    }

    value(name: NameId, external: boolean): SourceValue | null {
        const row = this.values.at(name.index());
        if (row === 0) return null;
        return external ? rowAt(this.published, row - 1) : rowAt(this.sourceValues, row - 1);
    }

    direct(name: NameId, external: boolean): Targets {
        let type = this.typeNames.at(name.index());
        if (external && type !== 0 && !this.syntax.isExported(this.sourceType(type).site)) type = 0;
        return new Targets(type, this.value(name, external));
    }

    definition(targets: Targets): NodeId | null {
        if (targets.type !== 0) return this.sourceType(targets.type).site;
        const first = firstSource(targets.value);
        return first === null ? null : this.syntax.definition(first.index());
    }
}

class Targets {
    readonly type: uint32;
    readonly value: ModuleValue | null;

    constructor(type: uint32, value: ModuleValue | null) {
        this.type = type;
        this.value = value;
    }
}

export class NamedLink {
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

class Edge {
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
    state: "Waiting" | "Resolving" | "Finished";
    failed: boolean;
    next: uint32;
    typeSite: NodeId | null;
    valueSite: NodeId | null;

    edges(): List<Edge> {
        if (this.pending === null) throw new Error("Finished binding");
        return this.pending;
    }

    finish(this: mut<Group>): void {
        this.pending = null;
        this.state = "Finished";
    }

    constructor(heads: Heads, answer: Targets) {
        this.pending = createList<Edge>();
        this.state = "Waiting";
        this.failed = false;
        this.next = 0;
        this.answer = answer;
        this.typeSite = answer.type === 0 ? null : heads.syntax.definitionName(heads.sourceType(answer.type).site);
        const first = firstSource(answer.value);
        this.valueSite = first === null ? null : heads.syntax.definitionName(heads.syntax.definition(first.index()));
    }
}

export class Links {
    private readonly heads: Heads;
    private index: PairIndex;
    private groups: List<Group>;
    private sites: PairIndex;
    private resolved: List<NamedLink>;

    private constructor(heads: Heads) {
        this.index = new PairIndex();
        this.groups = createList<Group>();
        this.sites = new PairIndex();
        this.resolved = createList<NamedLink>();
        this.heads = heads;
    }

    static bind(closure: Closure, heads: Heads, reports: mut<Reports>): Links | null {
        const links = new Links(heads);
        const order = components(closure);
        for (let component: uint32 = 0; component < order.count(); component += 1) {
            const start = rowCount(links.groups);
            for (let index = order.start(component); index < order.end(component); index += 1) {
                links.collect(closure, order.file(index));
            }
            for (let position = start; position < rowCount(links.groups); position += 1) {
                let group = editRow(links.groups, position);
                if (group.state === "Waiting" && !links.resolve(group, reports)) return null;
            }
        }
        return links;
    }

    private group(name: NameId, external: boolean): Group | null {
        const index = this.index.lookup(name.index(), external ? 1 : 0);
        return index === null ? null : rowAt(this.groups, index);
    }

    private collect(this: mut<Links>, closure: Closure, position: uint32): void {
        const syntax = closure.syntax;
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
                const previous = this.index.insert(name.index(), exporting ? 1 : 0, rowCount(this.groups));
                if (previous === null) appendRow(this.groups, new Group(this.heads, this.heads.direct(name, exporting)));
                appendRow(rowAt(this.groups, previous ?? (rowCount(this.groups) - 1)).edges(), edge);
            }
        }
        if (path !== file.parsed.pathCount()) throw new Error("Missing module edge");
    }

    private resolve(this: mut<Links>, start: mut<Group>, reports: mut<Reports>): boolean {
        let stack = createList<Group>();
        start.state = "Resolving";
        appendRow(stack, start);
        const syntax = this.heads.syntax;
        while (rowCount(stack) !== 0) {
            let group = editLast(stack);
            if (group.next === rowCount(group.edges())) {
                group.finish();
                popRow(stack);
                continue;
            }
            const edge = rowAt(group.edges(), group.next);
            const target = edge.key === null ? null : this.group(edge.key, edge.external);
            if (target !== null && target.state === "Waiting") {
                target.state = "Resolving";
                appendRow(stack, target);
                continue;
            }
            group.next += 1;
            if (edge.source === null || (target !== null && target.failed)) {
                group.failed = true;
                continue;
            }
            if (target !== null && target.state === "Resolving") {
                const first = rowAt(target.edges(), 0).bound;
                const issue = Finding.link("LINK04", syntax.span(edge.requested), syntax.spelling(edge.requested),
                    syntax.span(first));
                if (!reports.report(issue)) return false;
                group.failed = true;
                continue;
            }
            const answer = edge.source === "Core" || edge.source === "Collections" || edge.source === "Resources"
                ? this.heads.intrinsic(edge.source, syntax.spelling(edge.requested))
                : target !== null ? target.answer
                : edge.key === null ? null : this.heads.direct(edge.key, edge.external);
            if (!this.join(group, edge, edge.source, answer, reports)) return false;
        }
        return true;
    }

    private join(this: mut<Links>, group: mut<Group>, edge: Edge, source: uint32 | StandardModule, available: Targets | null,
        reports: mut<Reports>): boolean {
        const syntax = this.heads.syntax;
        if (available === null || (available.type === 0 && available.value === null)) {
            group.failed = true;
            if (source !== "Core" && source !== "Collections" && source !== "Resources" && !syntax.file(source).parsed.complete()) return true;
            const hidden = edge.key === null ? null : this.heads.definition(this.heads.direct(edge.key, false));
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
        const typeTarget = type === 0 ? null : this.heads.typeAt(type);
        this.sites.insert(edge.node.index(), 0, rowCount(this.resolved));
        appendRow(this.resolved, new NamedLink(source, typeTarget, value));
        return true;
    }

    link(node: NodeId): NamedLink | null {
        const index = this.sites.lookup(node.index(), 0);
        return index === null ? null : rowAt(this.resolved, index);
    }

    broken(name: NameId, external: boolean): boolean {
        const group = this.group(name, external);
        return group !== null && group.failed;
    }

    type(name: NameId): uint32 {
        const group = this.group(name, false);
        return group === null ? this.heads.typeNames.at(name.index()) : group.answer.type;
    }

    value(name: NameId, external: boolean): ModuleValue | null {
        const group = this.group(name, external);
        return group === null ? this.heads.value(name, external) : group.answer.value;
    }

    importedType(name: NameId): NodeId | null {
        const group = this.group(name, false);
        return group === null ? null : group.typeSite;
    }
}
