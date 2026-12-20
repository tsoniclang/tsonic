import type { CoreCatalog, CoreValue, Scalar } from "../model/core.js";
import { DeclarationId, type NameId, type NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import type { Closure, ModuleTarget } from "./closure.js";
import { components } from "./components.js";

export class TypeBinding {
    readonly kind: "Source" = "Source";
    readonly owner: DeclarationId;
    readonly site: NodeId;
    readonly position: uint32 | null;

    constructor(owner: DeclarationId, site: NodeId, position: uint32 | null) {
        this.owner = owner;
        this.site = site;
        this.position = position;
    }
}

export class Family {
    readonly kind: "Family" = "Family";
    private readonly first: DeclarationId;
    private rest: Uint32Vector | null = null;

    constructor(first: DeclarationId) { this.first = first; }

    count(): uint32 { return 1 + (this.rest?.count() ?? 0); }

    at(position: uint32): DeclarationId {
        if (position === 0) return this.first;
        if (this.rest === null) throw new RangeError("Invalid overload");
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

export class Heads {
    readonly syntax: Syntax;
    readonly core: CoreCatalog;
    private types = new List<TypeBinding | CoreValue>();
    aliases: Uint32Vector;
    private values: Uint32Vector;
    private families = new List<Family>();
    private published = new List<Family | null>();

    constructor(syntax: Syntax, core: CoreCatalog) {
        this.syntax = syntax;
        this.core = core;
        for (let index: uint32 = 0; index < core.count(); index += 1) this.types.append(core.at(index));
        this.aliases = new Uint32Vector(syntax.nameCount());
        this.values = new Uint32Vector(syntax.nameCount());
        for (let position: uint32 = 0; position < syntax.nameCount(); position += 1) {
            this.aliases.append(0);
            this.values.append(0);
        }
    }

    declareType(this: mut<Heads>, value: TypeBinding): uint32 {
        this.types.append(value);
        return this.types.count();
    }

    typeAt(code: uint32): TypeBinding | Scalar {
        const binding = this.types.at(code - 1);
        if (binding.kind === "OverflowScope") throw new Error("Value-only compiler operation");
        return binding;
    }

    sourceType(code: uint32): TypeBinding {
        const binding = this.typeAt(code);
        if (binding.kind !== "Source") throw new Error("Expected source type");
        return binding;
    }

    intrinsic(name: string): Targets | null {
        const binding = this.core.lookup(name);
        return binding === null ? null : new Targets(binding.kind === "Scalar" ? binding.position + 1 : 0, binding);
    }

    declare(this: mut<Heads>, name: NameId, id: DeclarationId): void {
        const row = this.values.at(name.index());
        if (row === 0) {
            this.families.append(new Family(id));
            this.values.replace(name.index(), this.families.count());
        } else this.families.at(row - 1).append(id, this.syntax.definitionCount());
    }

    close(this: mut<Heads>): void {
        for (let row: uint32 = 0; row < this.families.count(); row += 1) {
            this.published.append(this.families.at(row).visible(this.syntax));
        }
    }

    family(name: NameId, external: boolean): Family | null {
        const row = this.values.at(name.index());
        if (row === 0) return null;
        return external ? this.published.at(row - 1) : this.families.at(row - 1);
    }

    direct(name: NameId, external: boolean): Targets {
        let type = this.aliases.at(name.index());
        if (external && type !== 0 && !this.syntax.isExported(this.sourceType(type).site)) type = 0;
        return new Targets(type, this.family(name, external));
    }

    definition(targets: Targets): NodeId | null {
        if (targets.type !== 0) return this.sourceType(targets.type).site;
        if (targets.value?.kind === "Family") return this.syntax.definition(targets.value.at(0).index());
        return null;
    }
}

class Targets {
    readonly type: uint32;
    readonly value: Family | CoreValue | null;

    constructor(type: uint32, value: Family | CoreValue | null) {
        this.type = type;
        this.value = value;
    }
}

export class NamedLink {
    readonly module: uint32 | "Core";
    readonly type: TypeBinding | Scalar | null;
    readonly value: Family | CoreValue | null;

    constructor(module: uint32 | "Core", type: TypeBinding | Scalar | null, value: Family | CoreValue | null) {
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
        this.key = source === null || source === "Core" ? null : syntax.file(source).findName(syntax.spelling(this.requested));
    }
}

class Group {
    private pending: List<Edge> | null = new List<Edge>();
    answer: Targets;
    state: "Waiting" | "Resolving" | "Finished" = "Waiting";
    failed = false;
    next: uint32 = 0;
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
        this.answer = answer;
        this.typeSite = answer.type === 0 ? null : heads.syntax.child(heads.sourceType(answer.type).site, 0);
        this.valueSite = answer.value?.kind === "Family" ? heads.syntax.child(heads.syntax.definition(answer.value.at(0).index()), 0) : null;
    }
}

export class Links {
    private readonly heads: Heads;
    private index = new PairIndex();
    private groups = new List<Group>();
    private sites = new PairIndex();
    private resolved = new List<NamedLink>();

    private constructor(heads: Heads) { this.heads = heads; }

    static bind(closure: Closure, heads: Heads, reports: mut<Reports>): Links | null {
        const links = new Links(heads);
        const order = components(closure);
        for (let component: uint32 = 0; component < order.count(); component += 1) {
            const start = links.groups.count();
            for (let index = order.start(component); index < order.end(component); index += 1) {
                links.collect(closure, order.file(index));
            }
            for (let position = start; position < links.groups.count(); position += 1) {
                const group = links.groups.at(position);
                if (group.state === "Waiting" && !links.resolve(group, reports)) return null;
            }
        }
        return links;
    }

    private group(name: NameId, external: boolean): Group | null {
        const index = this.index.lookup(name.index(), external ? 1 : 0);
        return index === null ? null : this.groups.at(index);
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
                const previous = this.index.insert(name.index(), exporting ? 1 : 0, this.groups.count());
                if (previous === null) this.groups.append(new Group(this.heads, this.heads.direct(name, exporting)));
                this.groups.at(previous ?? (this.groups.count() - 1)).edges().append(edge);
            }
        }
        if (path !== file.parsed.pathCount()) throw new Error("Missing module edge");
    }

    private resolve(this: mut<Links>, start: mut<Group>, reports: mut<Reports>): boolean {
        const stack = new List<Group>();
        start.state = "Resolving";
        stack.append(start);
        const syntax = this.heads.syntax;
        while (stack.count() !== 0) {
            const group = stack.at(stack.count() - 1);
            if (group.next === group.edges().count()) {
                group.finish();
                stack.pop();
                continue;
            }
            const edge = group.edges().at(group.next);
            const target = edge.key === null ? null : this.group(edge.key, edge.external);
            if (target !== null && target.state === "Waiting") {
                target.state = "Resolving";
                stack.append(target);
                continue;
            }
            group.next += 1;
            if (edge.source === null || (target !== null && target.failed)) {
                group.failed = true;
                continue;
            }
            if (target !== null && target.state === "Resolving") {
                const first = target.edges().at(0).bound;
                const issue = Finding.link("LINK04", syntax.span(edge.requested), syntax.spelling(edge.requested),
                    syntax.span(first));
                if (!reports.report(issue)) return false;
                group.failed = true;
                continue;
            }
            const answer = edge.source === "Core" ? this.heads.intrinsic(syntax.spelling(edge.requested))
                : target !== null ? target.answer
                : edge.key === null ? null : this.heads.direct(edge.key, edge.external);
            if (!this.join(group, edge, edge.source, answer, reports)) return false;
        }
        return true;
    }

    private join(this: mut<Links>, group: mut<Group>, edge: Edge, source: uint32 | "Core", available: Targets | null,
        reports: mut<Reports>): boolean {
        const syntax = this.heads.syntax;
        if (available === null || (available.type === 0 && available.value === null)) {
            group.failed = true;
            if (source !== "Core" && !syntax.file(source).parsed.complete()) return true;
            const hidden = edge.key === null ? null : this.heads.definition(this.heads.direct(edge.key, false));
            const related = hidden === null ? null : syntax.span(syntax.child(hidden, 0));
            return reports.report(Finding.link("LINK03", syntax.span(edge.requested), syntax.spelling(edge.requested), related));
        }
        if (edge.typeOnly && available.type === 0) {
            group.failed = true;
            const original = available.value?.kind === "Family" ? syntax.definition(available.value.at(0).index()) : null;
            return reports.report(Finding.link("LINK05", syntax.span(edge.requested), syntax.spelling(edge.requested),
                original === null ? null : syntax.span(syntax.child(original, 0))));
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
        this.sites.insert(edge.node.index(), 0, this.resolved.count());
        this.resolved.append(new NamedLink(source, typeTarget, value));
        return true;
    }

    link(node: NodeId): NamedLink | null {
        const index = this.sites.lookup(node.index(), 0);
        return index === null ? null : this.resolved.at(index);
    }

    broken(name: NameId, external: boolean): boolean {
        return this.group(name, external)?.failed ?? false;
    }

    type(name: NameId): uint32 {
        return this.group(name, false)?.answer.type ?? this.heads.aliases.at(name.index());
    }

    value(name: NameId, external: boolean): Family | CoreValue | null {
        const group = this.group(name, external);
        return group === null ? this.heads.family(name, external) : group.answer.value;
    }

    importedType(name: NameId): NodeId | null {
        return this.group(name, false)?.typeSite ?? null;
    }
}
