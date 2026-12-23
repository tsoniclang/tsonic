import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { issueBIND01, issueBODY05, issueLINK03, issueLINK04, issueLINK05, issueLINK10 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { is, move, Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../platform/list.js";
import { Link, ModuleList } from "../syntax/declaration.js";
import { moduleExportList, moduleTypeExport, moduleTypeImport, namespaceLink, typeOnlyLink } from "../syntax/declaration-roles.js";
import type { SyntaxFile } from "../syntax/file.js";
import type { NameId, NodeId } from "../syntax/node.js";
import type { Syntax } from "../syntax/tree.js";
import type { Closure, ModuleTarget } from "./closure.js";
import { Components } from "./components.js";
import { definitionName, nameId, spelling } from "./declaration.js";
import type { Heads } from "./heads.js";
import { DeclaredType, firstSource, NamedLink, NamespaceValue, Targets, type TypeTarget, type ValueBinding } from "./symbol.js";

class Edge implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly requested: NodeId;
    readonly bound: NodeId;
    readonly source: ModuleTarget;
    readonly external: boolean;
    readonly typeOnly: boolean;
    readonly whole: boolean;
    readonly key: NameId | null;

    constructor(syntax: Syntax, node: NodeId, source: ModuleTarget, external: boolean, typeOnly: boolean) {
        const link = syntax.production(node);
        if (!is<Link>(link)) throw new Error("Expected a module link");
        const requested = link.name.of(node);
        const alias = link.alias;
        this.node = node;
        this.requested = requested;
        this.bound = alias === null ? requested : alias.of(node);
        this.source = source;
        this.external = external;
        this.typeOnly = typeOnly || link.role.same(typeOnlyLink);
        this.whole = link.role.same(namespaceLink);
        this.key = this.whole || source === null ? null
            : syntax.file(source.position).findName(spelling(syntax, requested));
    }
}

// Keep the first failed site even while the remaining edges are being
// resolved. A later import cannot turn a broken group into a name of the language.
class Waiting implements ImplicitlyCopyable {}
class Resolved implements ImplicitlyCopyable {}

class Failed implements ImplicitlyCopyable {
    readonly site: NodeId;
    constructor(site: NodeId) { this.site = site; }
}

class Active implements ImplicitlyCopyable {
    readonly next: uint32;
    readonly failure: Failed | null;
    constructor(next: uint32, failure: Failed | null) {
        this.next = next;
        this.failure = failure;
    }
}

class Group {
    private edges: List<Edge>;
    private state: Waiting | Active | Failed | Resolved;
    answer: Targets;
    typeSite: NodeId | null;
    private valueSite: NodeId | null;

    constructor(syntax: Syntax, answer: Targets) {
        this.edges = createList<Edge>();
        this.state = new Waiting();
        this.answer = answer;
        const type = answer.type;
        this.typeSite = is<DeclaredType>(type) ? definitionName(syntax, type.site) : null;
        const first = firstSource(answer.value);
        this.valueSite = first === null ? null : definitionName(syntax, syntax.definition(first.position));
    }

    site(): NodeId | null { return this.typeSite ?? this.valueSite; }

    waiting(): boolean { return is<Waiting>(this.state); }
    resolving(): boolean { return is<Active>(this.state); }

    failed(): boolean {
        const state = this.state;
        return is<Failed>(state) || (is<Active>(state) && state.failure !== null);
    }

    add(this: mut<Group>, edge: Edge): void {
        if (!this.waiting()) throw new Error("Late named binding");
        appendRow(this.edges, edge);
    }

    begin(this: mut<Group>): void {
        if (!this.waiting()) throw new Error("Repeated named binding");
        this.state = new Active(0, null);
    }

    first(): NodeId { return rowAt(this.edges, 0).bound; }

    current(): Edge | null {
        const state = this.state;
        if (!is<Active>(state)) throw new Error("Inactive named binding");
        return state.next === rowCount(this.edges) ? null : rowAt(this.edges, state.next);
    }

    advance(this: mut<Group>, failure: NodeId | null): void {
        const state = this.state;
        if (!is<Active>(state) || state.next >= rowCount(this.edges)) throw new Error("Missing named binding");
        const issue = failure === null ? null : new Failed(failure);
        this.state = new Active(state.next + 1, state.failure ?? issue);
    }

    finish(this: mut<Group>): void {
        const state = this.state;
        if (!is<Active>(state) || state.next !== rowCount(this.edges)) throw new Error("Unfinished named binding");
        this.state = state.failure ?? new Resolved();
        this.edges = createList<Edge>();
    }

    install(this: mut<Group>, name: NodeId, link: NamedLink): NodeId | null {
        const prior = link.type !== null && this.typeSite !== null ? this.typeSite
            : link.value !== null ? this.valueSite : null;
        if (prior !== null) return prior;
        if (link.type !== null) this.typeSite = name;
        if (link.value !== null) this.valueSite = name;
        this.answer = new Targets(link.type ?? this.answer.type, link.value ?? this.answer.value);
        return null;
    }
}

function missing(syntax: Syntax, heads: Heads, edge: Edge, source: Id<SyntaxFile>, reports: mut<Reports>): void {
    if (!syntax.file(source.position).parsed.complete()) return;
    const name = spelling(syntax, edge.requested);
    const left = syntax.items.left(syntax.file(source.position).parsed.unit().key(), name);
    if (left !== null) {
        reports.report(Finding.unavailable(issueLINK10, syntax.span(edge.requested), name, syntax.items.omission(left).reason));
        return;
    }
    const hidden = edge.key === null ? null : heads.definition(syntax, edge.key);
    const related = hidden === null ? null : syntax.span(definitionName(syntax, hidden));
    reports.report(Finding.named(issueLINK03, syntax.span(edge.requested), name, related));
}

function select(syntax: Syntax, heads: Heads, edge: Edge, available: Targets | null,
    reports: mut<Reports>): NamedLink | null {
    const source = edge.source;
    if (source === null) return null;
    if (available === null || (available.type === null && available.value === null)) {
        missing(syntax, heads, edge, source, reports);
        return null;
    }
    if (is<NamespaceValue>(available.value)) {
        reports.report(Finding.expected(issueBODY05, syntax.span(edge.requested), syntax.span(available.value.site), "Callable"));
        return null;
    }
    if (edge.typeOnly && available.type === null) {
        const first = firstSource(available.value);
        const name = first === null ? null : definitionName(syntax, syntax.definition(first.position));
        reports.report(Finding.named(issueLINK05, syntax.span(edge.requested),
            spelling(syntax, edge.requested), name === null ? null : syntax.span(name)));
        return null;
    }
    return new NamedLink(source, available.type, edge.typeOnly ? null : available.value);
}

// A module has no export with the name behind `n.`. It can have a declaration that is not exported.
export class MissingMember implements ImplicitlyCopyable {
    readonly hidden: NodeId | null;
    constructor(hidden: NodeId | null) { this.hidden = hidden; }
}

export class Links {
    private imports: PairIndex;
    private exports: PairIndex;
    private groups: List<Group>;
    private sites: PairIndex;
    private resolved: List<NamedLink>;

    private constructor() {
        this.imports = new PairIndex();
        this.exports = new PairIndex();
        this.groups = createList<Group>();
        this.sites = new PairIndex();
        this.resolved = createList<NamedLink>();
    }

    static bind(syntax: Syntax, closure: Closure, heads: Heads, reports: mut<Reports>): Links | null {
        let links = new Links();
        const order = new Components(syntax, closure);
        let stack = new IdList<Group>();
        for (let component: uint32 = 0; component < order.count(); component += 1) {
            const start = rowCount(links.groups);
            for (let index = order.start(component); index < order.end(component); index += 1) {
                links.collect(syntax, closure, heads, order.file(index));
            }
            for (let position = start; position < rowCount(links.groups); position += 1) {
                if (!rowAt(links.groups, position).waiting()) continue;
                editRow(links.groups, position).begin();
                stack.append(new Id<Group>(position));
                if (!links.resolve(syntax, heads, stack, reports)) return null;
            }
        }
        return move(links);
    }

    private group(name: NameId, external: boolean): uint32 | null {
        return external ? this.exports.lookup(name.position, 0) : this.imports.lookup(name.position, 0);
    }

    private collect(this: mut<Links>, syntax: Syntax, closure: Closure, heads: Heads, position: uint32): void {
        const file = syntax.file(position);
        const root = file.root();
        let path: uint32 = 0;
        for (let index: uint32 = 0; index < syntax.childCount(root); index += 1) {
            const item = syntax.child(root, index);
            const data = syntax.production(item);
            if (!is<ModuleList>(data)) continue;
            const exporting = data.role.same(moduleExportList) || data.role.same(moduleTypeExport);
            const typed = data.role.same(moduleTypeImport) || data.role.same(moduleTypeExport);
            const remote = data.path !== null;
            const source: ModuleTarget = remote ? closure.target(position, path) : new Id<SyntaxFile>(position);
            if (remote) path += 1;
            for (let slot: uint32 = 0; slot < data.links.count; slot += 1) {
                const node = syntax.child(item, data.links.first + slot);
                if (!closure.follows(file.parsed, position, data, node.position - file.start)) continue;
                const edge = new Edge(syntax, node, source, remote, typed);
                const name = nameId(syntax, edge.bound);
                const next = rowCount(this.groups);
                const prior = exporting ? this.exports.insert(name.position, 0, next)
                    : this.imports.insert(name.position, 0, next);
                if (prior === null) appendRow(this.groups, new Group(syntax, heads.direct(syntax, name, exporting)));
                editRow(this.groups, prior ?? next).add(edge);
            }
        }
        if (path !== file.parsed.pathCount()) throw new Error("Missing module edge");
    }

    private resolve(this: mut<Links>, syntax: Syntax, heads: Heads, stack: mut<IdList<Group>>,
        reports: mut<Reports>): boolean {
        while (stack.count() !== 0) {
            const position = stack.at(stack.count() - 1).position;
            const edge = rowAt(this.groups, position).current();
            if (edge === null) {
                editRow(this.groups, position).finish();
                stack.pop();
                continue;
            }
            const target = edge.key === null ? null : this.group(edge.key, edge.external);
            if (target !== null && rowAt(this.groups, target).waiting()) {
                editRow(this.groups, target).begin();
                stack.append(new Id<Group>(target));
                continue;
            }
            const link = this.follow(syntax, heads, edge, target, reports);
            if (reports.stopped()) return false;
            if (link === null) {
                editRow(this.groups, position).advance(edge.requested);
                continue;
            }
            const prior = editRow(this.groups, position).install(edge.bound, link);
            if (prior !== null) {
                editRow(this.groups, position).advance(edge.bound);
                if (!reports.report(Finding.plain(issueBIND01, syntax.span(edge.bound), syntax.span(prior)))) return false;
                continue;
            }
            editRow(this.groups, position).advance(null);
            this.sites.insert(edge.node.position, 0, rowCount(this.resolved));
            appendRow(this.resolved, link);
        }
        return true;
    }

    private follow(syntax: Syntax, heads: Heads, edge: Edge, target: uint32 | null, reports: mut<Reports>): NamedLink | null {
        const source = edge.source;
        if (source === null) return null;
        if (edge.whole) return new NamedLink(source, null, new NamespaceValue(edge.bound, source, edge.typeOnly));
        if (target !== null) {
            const group = rowAt(this.groups, target);
            if (group.failed()) return null;
            if (group.resolving()) {
                reports.report(Finding.named(issueLINK04, syntax.span(edge.requested),
                    spelling(syntax, edge.requested), syntax.span(group.first())));
                return null;
            }
            return select(syntax, heads, edge, group.answer, reports);
        }
        const declared = edge.key === null ? null : heads.direct(syntax, edge.key, edge.external);
        const absent = declared === null || (declared.type === null && declared.value === null);
        // A list without a path can pass a name of the language on.
        const direct = absent && !edge.external ? heads.language(spelling(syntax, edge.requested)) : declared;
        return select(syntax, heads, edge, direct, reports);
    }

    link(node: NodeId): NamedLink | null {
        const index = this.sites.lookup(node.position, 0);
        return index === null ? null : rowAt(this.resolved, index);
    }

    broken(name: NameId, external: boolean): boolean {
        const position = this.group(name, external);
        return position !== null && rowAt(this.groups, position).failed();
    }

    // The export behind `n.`. The answer is null if another place has the finding.
    member(syntax: Syntax, heads: Heads, space: NamespaceValue, name: string): Targets | MissingMember | null {
        const source = space.module;
        const file = syntax.file(source.position);
        const key = file.findName(name);
        const position = key === null ? null : this.group(key, true);
        if (position !== null && rowAt(this.groups, position).failed()) return null;
        const found = position !== null ? rowAt(this.groups, position).answer
            : key === null ? null : heads.direct(syntax, key, true);
        if (found !== null && (found.type !== null || found.value !== null)) return found;
        if (!file.parsed.complete()) return null;
        const hidden = key === null ? null : heads.definition(syntax, key);
        return new MissingMember(hidden === null ? null : definitionName(syntax, hidden));
    }

    type(heads: Heads, name: NameId): TypeTarget | null {
        const position = this.group(name, false);
        return position === null ? heads.namedType(name) : rowAt(this.groups, position).answer.type;
    }

    value(heads: Heads, name: NameId, external: boolean): ValueBinding | null {
        const position = this.group(name, external);
        return position === null ? heads.value(name, external) : rowAt(this.groups, position).answer.value;
    }

    exportedType(syntax: Syntax, heads: Heads, name: NameId): TypeTarget | null {
        const position = this.group(name, true);
        return position === null ? heads.direct(syntax, name, true).type : rowAt(this.groups, position).answer.type;
    }

    // The name in a list, or that of the declaration.
    exportSite(syntax: Syntax, heads: Heads, name: NameId): NodeId | null {
        const position = this.group(name, true);
        if (position !== null) return rowAt(this.groups, position).site();
        const definition = heads.definition(syntax, name);
        return definition === null ? null : definitionName(syntax, definition);
    }

    importedType(name: NameId): NodeId | null {
        const position = this.group(name, false);
        return position === null ? null : rowAt(this.groups, position).typeSite;
    }
}
