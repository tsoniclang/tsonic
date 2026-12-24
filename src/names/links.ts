import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { issueBIND01, issueBODY05, issueLINK02, issueLINK03, issueLINK04, issueLINK05, issueLINK10 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { is, move, Error, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../platform/list.js";
import { Link, ModuleList } from "../syntax/declaration.js";
import { moduleExportList, moduleTypeExport, moduleTypeImport, namespaceLink, typeOnlyLink } from "../syntax/declaration-roles.js";
import type { SyntaxFile } from "../syntax/file.js";
import type { NameId, NodeId } from "../syntax/node.js";
import type { Syntax } from "../syntax/tree.js";
import { AmbientConflict, ambientFinding, AmbientFailure, type AmbientMatch, type AmbientModule, AmbientOmission, AmbientRestriction,
    Ambients } from "./ambient.js";
import type { Closure, ModuleTarget } from "./closure.js";
import { Components } from "./components.js";
import { type DeclarationId, definitionName, nameId, spelling } from "./declaration.js";
import type { Heads } from "./heads.js";
import { DeclaredType, Family, firstSource, NamedLink, NamespaceValue, sameType, sameValue, Targets, type TypeTarget,
    type ValueBinding } from "./symbol.js";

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
    return new NamedLink(available.type, edge.typeOnly ? null : available.value);
}

// The meaning of both, or null if they are different declarations. One of them can offer the type only.
function shared(left: Targets, right: Targets): Targets | null {
    const type = left.type !== null && right.type !== null;
    const value = left.value !== null && right.value !== null;
    if ((!type && !value) || (type && !sameType(left.type, right.type)) || (value && !sameValue(left.value, right.value))) return null;
    return new Targets(left.type ?? right.type, left.value ?? right.value);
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
    // The names that lists export, and the functions behind them by their first declaration.
    private lists: IdList<Group>;
    private passed: PairIndex;
    // The first list that passes on a name from the source of the language.
    language: NodeId | null;
    private ambients: Ambients;

    private constructor(ambients: owned<Ambients>) {
        this.ambients = move(ambients);
        this.imports = new PairIndex();
        this.exports = new PairIndex();
        this.groups = createList<Group>();
        this.lists = new IdList<Group>();
        this.passed = new PairIndex();
        this.language = null;
    }

    static bind(syntax: Syntax, closure: Closure, heads: Heads, reports: mut<Reports>): Links | null {
        let links = new Links(closure.ambients.copied());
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
        for (let slot: uint32 = 0; slot < links.lists.count(); slot += 1) {
            const value = rowAt(links.groups, links.lists.at(slot).position).answer.value;
            if (is<Family>(value)) links.passed.insert(value.first.position, 0, slot);
        }
        if (!links.admitAmbients(syntax, heads, reports)) return null;
        return move(links);
    }

    // Whether a list exports the functions of this family.
    exportsFamily(first: DeclarationId): boolean { return this.passed.lookup(first.position, 0) !== null; }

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
                if (prior === null) {
                    appendRow(this.groups, new Group(syntax, heads.direct(syntax, name, exporting)));
                    if (exporting) this.lists.append(new Id<Group>(next));
                }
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
            const ambient = target === null && !edge.external ? this.unread(syntax, edge) : null;
            if (ambient !== null) {
                editRow(this.groups, ambient).begin();
                stack.append(new Id<Group>(ambient));
                continue;
            }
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
            if (this.language === null && heads.ofLanguage(syntax, link.type, link.value)) this.language = edge.requested;
        }
        return true;
    }

    private follow(syntax: Syntax, heads: Heads, edge: Edge, target: uint32 | null, reports: mut<Reports>): NamedLink | null {
        const source = edge.source;
        if (source === null) return null;
        if (edge.whole) return new NamedLink(null, new NamespaceValue(edge.bound, source, edge.typeOnly));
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
        if (!absent || edge.external) return select(syntax, heads, edge, declared, reports);
        // A list without a path can pass on a name of the language or of an ambient module.
        const name = spelling(syntax, edge.requested);
        const language = heads.language(syntax, name);
        const match: AmbientMatch | null = language ?? this.ambient(syntax, heads, source.position, name);
        if (match === null || is<Targets>(match)) return select(syntax, heads, edge, match, reports);
        const finding = ambientFinding(match, syntax.span(edge.requested), name);
        if (finding !== null) reports.report(move(finding));
        return null;
    }

    broken(name: NameId, external: boolean): boolean {
        const position = this.group(name, external);
        return position !== null && rowAt(this.groups, position).failed();
    }

    // The export behind `n.`. The answer is null if another place has the finding.
    member(syntax: Syntax, heads: Heads, source: Id<SyntaxFile>, name: string): Targets | MissingMember | null {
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

    // An export of an ambient module that is asked for and was not read yet.
    private unread(syntax: Syntax, edge: Edge): uint32 | null {
        const source = edge.source;
        if (source === null) return null;
        const name = spelling(syntax, edge.requested);
        const key = syntax.file(source.position).parsed.unit().key();
        for (let position: uint32 = 0; position < this.ambients.count(); position += 1) {
            const row = this.ambients.among(position, source.position, key);
            const word = row === null ? null : syntax.file(row.module.position).findName(name);
            const group = word === null ? null : this.group(word, true);
            if (group !== null && rowAt(this.groups, group).waiting()) return group;
        }
        return null;
    }

    // What the ambient modules of its package offer to a file under this name. Null if none has it.
    ambient(syntax: Syntax, heads: Heads, file: uint32, name: string): AmbientMatch | null {
        let match: AmbientMatch | null = null;
        const key = syntax.file(file).parsed.unit().key();
        for (let position: uint32 = 0; position < this.ambients.count(); position += 1) {
            const row = this.ambients.among(position, file, key);
            const found = row === null ? null : this.offered(syntax, heads, row, name);
            if (row === null || found === null) continue;
            if (is<AmbientFailure>(found)) return found;
            if (match === null) match = is<Targets>(found) && !this.ambients.allowed(row, file) ? new AmbientRestriction(row) : found;
            else {
                const both = is<Targets>(match) && is<Targets>(found) ? shared(match, found) : null;
                if (both === null) return new AmbientConflict(row);
                match = both;
            }
        }
        return match === null && this.ambients.lacks(key.instance) ? new AmbientFailure() : match;
    }

    // Whether a target has described an ambient module of the file. It has only the names that the sources ask for.
    describes(syntax: Syntax, file: uint32): boolean {
        const key = syntax.file(file).parsed.unit().key();
        for (let position: uint32 = 0; position < this.ambients.count(); position += 1) {
            const row = this.ambients.among(position, file, key);
            if (row !== null && syntax.file(row.module.position).parsed.unit().described()) return true;
        }
        return false;
    }

    private offered(syntax: Syntax, heads: Heads, row: AmbientModule, name: string): Targets | AmbientOmission | AmbientFailure | null {
        const found = this.member(syntax, heads, row.module, name);
        if (found === null) return new AmbientFailure();
        if (is<Targets>(found)) return found;
        const left = syntax.items.left(syntax.file(row.module.position).parsed.unit().key(), name);
        return left === null ? null : new AmbientOmission(syntax.items.omission(left).reason);
    }

    // An ambient module cannot have a name of the language, unless it passes on what the language means by it.
    private admitAmbients(syntax: Syntax, heads: Heads, reports: mut<Reports>): boolean {
        if (this.ambients.count() === 0) return true;
        const names = heads.languageNames(syntax);
        for (let position: uint32 = 0; position < this.ambients.count(); position += 1) {
            const row = this.ambients.at(position);
            const file = syntax.file(row.module.position);
            for (let word: uint32 = 0; word < rowCount(names); word += 1) {
                const name = rowAt(names, word);
                const found = this.offered(syntax, heads, row, name);
                const own = heads.language(syntax, name);
                if (found === null || is<AmbientFailure>(found)
                    || (is<Targets>(found) && own !== null && shared(found, own) !== null)) continue;
                const key = file.findName(name);
                const site = key === null ? null : this.exportSite(syntax, heads, key);
                const related = site === null ? null : syntax.span(site);
                if (!reports.report(Finding.named(issueLINK02, row.place, name, related))) return false;
            }
        }
        return true;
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
