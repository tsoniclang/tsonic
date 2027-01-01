import { TextIndex } from "../../base/text/text-index.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import {
    issueBIND01,
    issueBODY05,
    issueLINK03,
    issueLINK04,
    issueLINK05,
    issueLINK10,
} from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Span } from "../../source/span.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, move, Error, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import { Link, ModuleList } from "../../syntax/nodes/declaration.js";
import {
    type LinkRole,
    moduleExportList,
    moduleTypeExport,
    moduleTypeImport,
    namespaceLink,
    typeOnlyLink,
} from "../../syntax/tokens/declaration-roles.js";
import type { SyntaxFile } from "../../syntax/events/file.js";
import type { NameId, Node, NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import {
    AmbientConflict,
    ambientFinding,
    AmbientFailure,
    type AmbientMatch,
    type AmbientModule,
    AmbientOmission,
    Ambients,
    SlashBinding,
    type SlashModule,
} from "../bindings/ambient.js";
import type { Closure, ModuleTarget } from "../bindings/closure.js";
import { Components } from "./components.js";
import { type DeclarationId, definitionName, nameId, spelling } from "../declarations/declaration.js";
import type { Heads } from "../bindings/heads.js";
import {
    DeclaredType,
    Family,
    firstSource,
    NamedLink,
    NamespaceValue,
    NativeValue,
    sameType,
    sameValue,
    Targets,
    type TypeTarget,
    type ValueBinding,
} from "../declarations/symbol.js";

// What a link asks for: a name, or with `* as n` the module.
class Asked implements ImplicitlyCopyable {
    readonly requested: NodeId;
    readonly bound: NodeId;
    readonly name: string;
    readonly typeOnly: boolean;
    readonly whole: boolean;
    // The name comes from `export * from`, which is the place of both.
    readonly star: boolean;

    constructor(requested: NodeId, bound: NodeId, name: owned<string>, role: LinkRole | null, typeOnly: boolean) {
        this.requested = requested;
        this.bound = bound;
        this.name = name;
        this.typeOnly = typeOnly || (role !== null && role.same(typeOnlyLink));
        this.whole = role !== null && role.same(namespaceLink);
        this.star = role === null;
    }

    // Only the Link children of a ModuleList reach this reader. Stars have their own requests.
    static link(syntax: Syntax, node: NodeId, typeOnly: boolean): Asked {
        const link = syntax.production(node);
        if (!is<Link>(link)) {
            throw new Error("Expected a module link");
        }
        const requested = link.name.of(node);
        const alias = link.alias;
        return new Asked(
            requested,
            alias === null ? requested : alias.of(node),
            spelling(syntax, requested),
            link.role,
            typeOnly,
        );
    }
}

function exportedKey(syntax: Syntax, file: uint32, name: string): NameId | null {
    const source = syntax.file(file);
    const local = source.parsed.unit().described() ? syntax.items.importedName(file, name) : name;
    return local === null ? null : source.findName(local);
}

class Edge implements ImplicitlyCopyable {
    readonly asked: Asked;
    readonly source: ModuleTarget;
    readonly external: boolean;
    readonly key: NameId | null;

    constructor(syntax: Syntax, asked: Asked, source: ModuleTarget, external: boolean) {
        this.asked = asked;
        this.source = source;
        this.external = external;
        this.key =
            asked.whole || source === null
                ? null
                : external
                  ? exportedKey(syntax, source.position, asked.name)
                  : syntax.file(source.position).findName(asked.name);
    }
}

// Keep the first failed site even while the remaining edges are being
// resolved. A later import cannot turn a broken group into a name of the language.
class Waiting implements ImplicitlyCopyable {}
class Resolved implements ImplicitlyCopyable {}

class Failed implements ImplicitlyCopyable {
    readonly site: NodeId;
    constructor(site: NodeId) {
        this.site = site;
    }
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
    private readonly bound: NodeId;
    private readonly renamed: boolean;
    private edges: List<Edge>;
    private state: Waiting | Active | Failed | Resolved;
    answer: Targets;
    typeSite: NodeId | null;
    private valueSite: NodeId | null;
    // The first `export * from` that gives this name.
    private star: NodeId | null;
    // The last one that gives another declaration.
    private other: NodeId | null;

    constructor(syntax: Syntax, answer: Targets, request: Asked) {
        this.bound = request.bound;
        this.renamed = !request.bound.same(request.requested);
        this.edges = createList<Edge>();
        this.state = new Waiting();
        this.answer = answer;
        const type = answer.type;
        this.typeSite = is<DeclaredType>(type) ? definitionName(syntax, type.site) : null;
        const first = firstSource(answer.value);
        this.valueSite = first === null ? null : definitionName(syntax, syntax.definition(first.position));
        this.star = null;
        this.other = null;
    }

    site(): NodeId | null {
        return this.typeSite ?? this.valueSite;
    }
    valueOrigin(): NodeId | null {
        return this.star ?? this.valueSite;
    }

    waiting(): boolean {
        return is<Waiting>(this.state);
    }
    resolving(): boolean {
        return is<Active>(this.state);
    }

    failed(): boolean {
        const state = this.state;
        return is<Failed>(state) || (is<Active>(state) && state.failure !== null);
    }

    // Collection of the whole component ends before the first group starts.
    add(this: mut<Group>, edge: Edge): void {
        if (!this.waiting()) {
            throw new Error("Late named binding");
        }
        appendRow(this.edges, edge);
    }

    // A waiting group enters the stack once. Only active groups are on it.
    begin(this: mut<Group>): void {
        if (!this.waiting()) {
            throw new Error("Repeated named binding");
        }
        this.state = new Active(0, null);
    }

    imported(): ImportedName {
        return new ImportedName(this.bound, this.renamed, this.answer);
    }

    first(): NodeId {
        return this.bound;
    }

    // The top group advances after each answered edge and finishes only at the end.
    current(): Edge | null {
        const state = this.state;
        if (!is<Active>(state)) {
            throw new Error("Inactive named binding");
        }
        return state.next === rowCount(this.edges) ? null : rowAt(this.edges, state.next);
    }

    advance(this: mut<Group>, failure: NodeId | null): void {
        const state = this.state;
        if (!is<Active>(state) || state.next >= rowCount(this.edges)) {
            throw new Error("Missing named binding");
        }
        const issue = failure === null ? null : new Failed(failure);
        this.state = new Active(state.next + 1, state.failure ?? issue);
    }

    finish(this: mut<Group>): void {
        const state = this.state;
        if (!is<Active>(state) || state.next !== rowCount(this.edges)) {
            throw new Error("Unfinished named binding");
        }
        this.state = state.failure ?? new Resolved();
        this.edges = createList<Edge>();
    }

    install(this: mut<Group>, name: NodeId, link: NamedLink): NodeId | null {
        const prior =
            link.type !== null && this.typeSite !== null ? this.typeSite : link.value !== null ? this.valueSite : null;
        if (prior !== null) {
            return prior;
        }
        if (link.type !== null) {
            this.typeSite = name;
        }
        if (link.value !== null) {
            this.valueSite = name;
        }
        this.answer = new Targets(link.type ?? this.answer.type, link.value ?? this.answer.value);
        return null;
    }

    // A name from `export * from`. All of them have to lead to one declaration, and `place` is where its file exports it.
    join(this: mut<Group>, site: NodeId, link: NamedLink, place: NodeId | null): NodeId | null {
        const prior = this.star;
        const given = new Targets(link.type, link.value);
        const both = prior === null ? given : shared(this.answer, given);
        if (both === null) {
            return prior;
        }
        this.answer = both;
        if (prior !== null) {
            return null;
        }
        this.star = site;
        this.typeSite = place;
        return null;
    }

    // Whether the finding for this `export * from` is there already: here, or in the file behind it if that one gives both.
    told(this: mut<Group>, site: NodeId): boolean {
        const star = this.star;
        const other = this.other;
        if ((star !== null && star.same(site)) || (other !== null && other.same(site))) {
            return true;
        }
        this.other = site;
        return false;
    }
}

function missing(syntax: Syntax, heads: Heads, edge: Edge, source: Id<SyntaxFile>, reports: mut<Reports>): void {
    if (!syntax.file(source.position).parsed.complete()) {
        return;
    }
    const name = edge.asked.name;
    const left = syntax.items.left(syntax.file(source.position).parsed.unit().key(), name);
    if (left !== null) {
        reports.report(
            Finding.unavailable(
                issueLINK10,
                syntax.span(edge.asked.requested),
                name,
                syntax.items.omission(left).reason,
            ),
        );
        return;
    }
    const hidden = edge.key === null ? null : heads.definition(syntax, edge.key);
    const related = hidden === null ? null : syntax.span(definitionName(syntax, hidden));
    reports.report(Finding.named(issueLINK03, syntax.span(edge.asked.requested), name, related));
}

// `export type *` does not pass on a name that is no type.
class LeftOut implements ImplicitlyCopyable {}

function select(syntax: Syntax, asked: Asked, available: Targets, reports: mut<Reports>): NamedLink | null {
    if (is<NamespaceValue>(available.value)) {
        reports.report(
            Finding.expected(issueBODY05, syntax.span(asked.requested), syntax.span(available.value.site), "Callable"),
        );
        return null;
    }
    if (asked.typeOnly && available.type === null) {
        const first = firstSource(available.value);
        const name = first === null ? null : definitionName(syntax, syntax.definition(first.position));
        reports.report(
            Finding.named(
                issueLINK05,
                syntax.span(asked.requested),
                asked.name,
                name === null ? null : syntax.span(name),
            ),
        );
        return null;
    }
    return new NamedLink(available.type, asked.typeOnly ? null : available.value);
}

function twice(name: string): string {
    let text = createText();
    appendText(text, "Both modules export ");
    appendText(text, name);
    appendText(text, ". Say which one is meant, as in export { ");
    appendText(text, name);
    appendText(text, " } from.");
    return finishText(text);
}

// The meaning of both, or null if they are different declarations. One of them can offer the type only.
function shared(left: Targets, right: Targets): Targets | null {
    const type = left.type !== null && right.type !== null;
    const value = left.value !== null && right.value !== null;
    if (
        (!type && !value) ||
        (type && !sameType(left.type, right.type)) ||
        (value && !sameValue(left.value, right.value))
    ) {
        return null;
    }
    return new Targets(left.type ?? right.type, left.value ?? right.value);
}

export function unavailableNative(syntax: Syntax, group: NativeValue, site: Span): Finding {
    const name = syntax.items.binding(group.position).name;
    const key = syntax.file(group.file).parsed.unit().key();
    const left = syntax.items.left(key, name);
    const reason = left === null ? "the export has no form in Tsonic" : syntax.items.omission(left).reason;
    return Finding.unavailable(issueLINK10, site, name, reason);
}

// A module has no export with the name behind `n.`. It can have a declaration that is not exported.
export class MissingMember implements ImplicitlyCopyable {
    readonly hidden: NodeId | null;
    constructor(hidden: NodeId | null) {
        this.hidden = hidden;
    }
}

export class ImportedName implements ImplicitlyCopyable {
    readonly local: NodeId;
    readonly renamed: boolean;
    readonly targets: Targets;

    constructor(local: NodeId, renamed: boolean, targets: Targets) {
        this.local = local;
        this.renamed = renamed;
        this.targets = targets;
    }
}

export class Links {
    private imports: PairIndex;
    private exports: PairIndex;
    private groups: List<Group>;
    // The names that lists export, and the functions behind them by their first declaration.
    private lists: IdList<Group>;
    private passed: PairIndex;
    // The files where a finding at `export * from` says why names can be missing.
    private unsure: PairIndex;
    private ambients: Ambients;
    private slashOwners: TextIndex;
    private slashes: List<SlashBinding>;

    private constructor(ambients: owned<Ambients>) {
        this.ambients = move(ambients);
        this.slashOwners = new TextIndex(0xffff_ffff);
        this.slashes = createList<SlashBinding>();
        this.imports = new PairIndex();
        this.exports = new PairIndex();
        this.groups = createList<Group>();
        this.lists = new IdList<Group>();
        this.passed = new PairIndex();
        this.unsure = new PairIndex();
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
                if (!rowAt(links.groups, position).waiting()) {
                    continue;
                }
                editRow(links.groups, position).begin();
                stack.append(new Id<Group>(position));
                if (!links.resolve(syntax, heads, stack, reports)) {
                    return null;
                }
            }
        }
        for (let slot: uint32 = 0; slot < links.lists.count(); slot += 1) {
            const value = rowAt(links.groups, links.lists.at(slot).position).answer.value;
            if (is<Family>(value)) {
                links.passed.insert(value.first.position, 0, slot);
            }
        }
        for (let i: uint32 = 0; i < rowCount(closure.slashes); i += 1) {
            links.bindSlash(syntax, heads, rowAt(closure.slashes, i), reports);
        }
        return move(links);
    }

    private bindSlash(this: mut<Links>, syntax: Syntax, heads: Heads, row: SlashModule, reports: mut<Reports>): void {
        const setting = row.setting;
        const name = setting.exported;
        const found = this.member(syntax, heads, row.module, name);
        const value = is<Targets>(found) ? found.value : null;
        if (is<Family>(value)) {
            const binding = new SlashBinding(setting, value.first);
            this.slashOwners.intern(binding.owner);
            appendRow(this.slashes, binding);
            return;
        }
        const left = syntax.items.left(syntax.file(row.module.position).parsed.unit().key(), name);
        if (left !== null) {
            reports.report(
                Finding.unavailable(issueLINK10, setting.nameSpan, name, syntax.items.omission(left).reason),
            );
            return;
        }
        reports.report(Finding.named(issueLINK03, setting.nameSpan, name, null));
    }

    slashCount(): uint32 {
        return rowCount(this.slashes);
    }
    slashAt(position: uint32): SlashBinding {
        return rowAt(this.slashes, position);
    }
    slash(owner: string): SlashBinding | null {
        const index = this.slashOwners.lookup(owner);
        return index === null ? null : this.slashAt(index);
    }

    // Whether a list exports the functions of this family.
    exportsFamily(first: DeclarationId): boolean {
        return this.passed.lookup(first.position, 0) !== null;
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
            if (!is<ModuleList>(data)) {
                continue;
            }
            const exporting = data.role.same(moduleExportList) || data.role.same(moduleTypeExport);
            const typed = data.role.same(moduleTypeImport) || data.role.same(moduleTypeExport);
            const remote = data.path !== null;
            const source: ModuleTarget = remote ? closure.target(position, path) : new Id<SyntaxFile>(position);
            if (remote) {
                path += 1;
            }
            for (let slot: uint32 = 0; slot < data.links.count; slot += 1) {
                const node = syntax.child(item, data.links.first + slot);
                if (!closure.follows(file.parsed, position, data, node.position - file.start)) {
                    continue;
                }
                const edge = new Edge(syntax, Asked.link(syntax, node, typed), source, remote);
                const name = nameId(syntax, edge.asked.bound);
                this.add(edge, name, exporting, new Group(syntax, heads.direct(syntax, name, exporting), edge.asked));
            }
        }
        // Each list with a path consumes one path, even if none of its names is needed.
        if (path !== file.parsed.pathCount()) {
            throw new Error("Missing module edge");
        }
        if (closure.unsure(position)) {
            this.unsure.insert(position, 0, 0);
        }
        for (let next = closure.firstPassed(position); next < closure.firstPassed(position + 1); next += 1) {
            const row = closure.passedAt(next);
            const name = file.nameOf(row.word);
            const site = new Id<Node>(file.start + row.site);
            const asked = new Asked(site, site, file.parsed.rows.words.key(row.word), null, row.typeOnly);
            const edge = new Edge(syntax, asked, new Id<SyntaxFile>(row.source), true);
            this.add(edge, name, true, new Group(syntax, new Targets(null, null), asked));
        }
    }

    // `fresh` is for a name that has no link yet.
    private add(this: mut<Links>, edge: Edge, name: NameId, exporting: boolean, fresh: owned<Group>): void {
        const next = rowCount(this.groups);
        const prior = exporting
            ? this.exports.insert(name.position, 0, next)
            : this.imports.insert(name.position, 0, next);
        if (prior === null) {
            appendRow(this.groups, move(fresh));
            if (exporting) {
                this.lists.append(new Id<Group>(next));
            }
        }
        editRow(this.groups, prior ?? next).add(edge);
    }

    private resolve(
        this: mut<Links>,
        syntax: Syntax,
        heads: Heads,
        stack: mut<IdList<Group>>,
        reports: mut<Reports>,
    ): boolean {
        while (stack.count() !== 0) {
            const position = stack.at(stack.count() - 1).position;
            const edge = rowAt(this.groups, position).current();
            if (edge === null) {
                editRow(this.groups, position).finish();
                stack.pop();
                continue;
            }
            const link = this.follow(syntax, heads, edge, reports);
            if (reports.stopped()) {
                return false;
            }
            if (is<Id<Group>>(link)) {
                editRow(this.groups, link.position).begin();
                stack.append(link);
                continue;
            }
            if (link === null) {
                editRow(this.groups, position).advance(edge.asked.requested);
                continue;
            }
            if (is<LeftOut>(link)) {
                editRow(this.groups, position).advance(null);
                continue;
            }
            const asked = edge.asked;
            const place = asked.star && edge.key !== null ? this.exportSite(syntax, heads, edge.key) : null;
            const prior = asked.star
                ? editRow(this.groups, position).join(asked.bound, link, place)
                : editRow(this.groups, position).install(asked.bound, link);
            if (prior !== null) {
                editRow(this.groups, position).advance(asked.bound);
                if (asked.star && editRow(this.groups, position).told(asked.bound)) {
                    continue;
                }
                const reason = asked.star ? twice(asked.name) : null;
                if (
                    !reports.report(Finding.hinted(issueBIND01, syntax.span(asked.bound), syntax.span(prior), reason))
                ) {
                    return false;
                }
                continue;
            }
            editRow(this.groups, position).advance(null);
        }
        return true;
    }

    // Return the group to resolve first, or the answer to this request.
    private follow(
        syntax: Syntax,
        heads: Heads,
        edge: Edge,
        reports: mut<Reports>,
    ): NamedLink | LeftOut | Id<Group> | null {
        const source = edge.source;
        if (source === null) {
            return null;
        }
        const asked = edge.asked;
        if (asked.whole) {
            return new NamedLink(null, new NamespaceValue(asked.bound, source, asked.typeOnly));
        }
        const target = edge.key === null ? null : this.group(edge.key, edge.external);
        let available = target === null && edge.key !== null ? heads.direct(syntax, edge.key, edge.external) : null;
        if (target === null && (available === null || (available.type === null && available.value === null))) {
            if (edge.external) {
                const binding = syntax.items.nativeExport(source.position, asked.name);
                if (binding !== null) {
                    return select(syntax, asked, new Targets(null, new NativeValue(binding, source.position)), reports);
                }
                if (this.unsure.lookup(source.position, 0) !== null) {
                    return null;
                }
            } else if (syntax.file(source.position).parsed.unit().key().language()) {
                available = heads.language(asked.name);
            } else {
                available = null;
            }
        }
        // A missing local export may come from an automatic import.
        const ambient = target === null && !edge.external && available === null;
        const dependency = ambient ? this.unread(syntax, source, asked.name) : target;
        if (dependency !== null) {
            const group = rowAt(this.groups, dependency);
            if (group.waiting()) {
                return new Id<Group>(dependency);
            }
            if (group.failed()) {
                return null;
            }
            if (group.resolving()) {
                reports.report(
                    Finding.named(issueLINK04, syntax.span(asked.requested), asked.name, syntax.span(group.first())),
                );
                return null;
            }
            available = group.answer;
        } else if (ambient) {
            const match = this.ambient(syntax, heads, source.position, asked.name, asked.typeOnly);
            if (match !== null && !is<Targets>(match)) {
                const finding = ambientFinding(match, syntax.span(asked.requested), asked.name);
                if (finding !== null) {
                    reports.report(move(finding));
                }
                return null;
            }
            available = match;
        }
        if (asked.star && asked.typeOnly && available !== null && available.type === null) {
            return new LeftOut();
        }
        if (available === null || (available.type === null && available.value === null)) {
            missing(syntax, heads, edge, source, reports);
            return null;
        }
        return select(syntax, asked, available, reports);
    }

    broken(name: NameId, external: boolean): boolean {
        const position = this.group(name, external);
        return position !== null && rowAt(this.groups, position).failed();
    }

    // The export behind `n.`. The answer is null if another place has the finding.
    member(syntax: Syntax, heads: Heads, source: Id<SyntaxFile>, name: string): Targets | MissingMember | null {
        const file = syntax.file(source.position);
        const key = exportedKey(syntax, source.position, name);
        const position = key === null ? null : this.group(key, true);
        if (position !== null && rowAt(this.groups, position).failed()) {
            return null;
        }
        const found =
            position !== null
                ? rowAt(this.groups, position).answer
                : key === null
                  ? null
                  : heads.direct(syntax, key, true);
        if (found !== null && (found.type !== null || found.value !== null)) {
            return found;
        }
        if (!file.parsed.complete() || this.unsure.lookup(source.position, 0) !== null) {
            return null;
        }
        const hidden = key === null ? null : heads.definition(syntax, key);
        return new MissingMember(hidden === null ? null : definitionName(syntax, hidden));
    }

    // A waiting or active group still has no answer. Only a waiting group can be started.
    private unread(syntax: Syntax, source: Id<SyntaxFile>, name: string): uint32 | null {
        const key = syntax.file(source.position).parsed.unit().key();
        for (let position: uint32 = 0; position < this.ambients.count(); position += 1) {
            const row = this.ambients.among(position, source.position, key);
            const word = row === null ? null : exportedKey(syntax, row.module.position, name);
            const group = word === null ? null : this.group(word, true);
            if (group === null) {
                continue;
            }
            const binding = rowAt(this.groups, group);
            if (binding.waiting() || binding.resolving()) {
                return group;
            }
        }
        return null;
    }

    // What the ambient modules of its package offer to a file under this name. Null if none has it.
    ambient(syntax: Syntax, heads: Heads, file: uint32, name: string, typeOnly: boolean): AmbientMatch | null {
        let match: Targets | AmbientOmission | null = null;
        let typeRoute: uint32 | null = null;
        let valueRoute: uint32 | null = null;
        const key = syntax.file(file).parsed.unit().key();
        for (let position: uint32 = 0; position < this.ambients.count(); position += 1) {
            const row = this.ambients.among(position, file, key);
            const found = row === null ? null : this.offered(syntax, heads, row, name);
            if (row === null || found === null) {
                continue;
            }
            if (is<AmbientFailure>(found)) {
                return found;
            }
            if (match === null) {
                match = found;
            } else {
                const both = is<Targets>(match) && is<Targets>(found) ? shared(match, found) : null;
                if (both === null) {
                    return new AmbientConflict(row);
                }
                match = both;
            }
            // Choose a route for each meaning without hiding a conflicting declaration.
            if (!is<Targets>(found)) {
                continue;
            }
            const allowed = this.ambients.restriction(position, file) === null;
            if (found.type !== null && (typeRoute === null || allowed)) {
                typeRoute = position;
            }
            if (found.value !== null && (valueRoute === null || allowed)) {
                valueRoute = position;
            }
        }
        const route = typeOnly ? (typeRoute ?? valueRoute) : (valueRoute ?? typeRoute);
        const restriction = route === null ? null : this.ambients.restriction(route, file);
        if (restriction !== null) {
            return restriction;
        }
        return match === null && this.ambients.lacks(key.instance) ? new AmbientFailure() : match;
    }

    // Whether a target has described an ambient module of the file. It has only the names that the sources ask for.
    describes(syntax: Syntax, file: uint32): boolean {
        const key = syntax.file(file).parsed.unit().key();
        for (let position: uint32 = 0; position < this.ambients.count(); position += 1) {
            const row = this.ambients.among(position, file, key);
            if (row !== null && syntax.file(row.module.position).parsed.unit().described()) {
                return true;
            }
        }
        return false;
    }

    private offered(
        syntax: Syntax,
        heads: Heads,
        row: AmbientModule,
        name: string,
    ): Targets | AmbientOmission | AmbientFailure | null {
        const found = this.member(syntax, heads, row.module, name);
        if (found === null) {
            return new AmbientFailure();
        }
        if (is<Targets>(found)) {
            return found;
        }
        const left = syntax.items.left(syntax.file(row.module.position).parsed.unit().key(), name);
        return left === null ? null : new AmbientOmission(syntax.items.omission(left).reason);
    }

    type(heads: Heads, name: NameId): TypeTarget | null {
        const position = this.group(name, false);
        return position === null ? heads.namedType(name) : rowAt(this.groups, position).answer.type;
    }

    importCount(): uint32 {
        return this.imports.count();
    }
    importAt(position: uint32): ImportedName {
        return rowAt(this.groups, this.imports.valueAt(position)).imported();
    }

    importedValue(name: NameId): ValueBinding | null {
        const position = this.group(name, false);
        return position === null ? null : rowAt(this.groups, position).answer.value;
    }

    value(heads: Heads, name: NameId, external: boolean): ValueBinding | null {
        const position = this.group(name, external);
        const value = position === null ? heads.value(name, external) : rowAt(this.groups, position).answer.value;
        // A native identity is visible through importedValue for binds only.
        return is<NativeValue>(value) ? null : value;
    }

    exportedType(syntax: Syntax, heads: Heads, name: NameId): TypeTarget | null {
        const position = this.group(name, true);
        return position === null ? heads.direct(syntax, name, true).type : rowAt(this.groups, position).answer.type;
    }

    // The name in a list, or that of the declaration.
    exportSite(syntax: Syntax, heads: Heads, name: NameId): NodeId | null {
        const position = this.group(name, true);
        if (position !== null) {
            return rowAt(this.groups, position).site();
        }
        const definition = heads.definition(syntax, name);
        return definition === null ? null : definitionName(syntax, definition);
    }

    // Keep the exporting module's own spelling. Direct overloads each use their declaration.
    exportValueSite(name: NameId): NodeId | null {
        const position = this.group(name, true);
        return position === null ? null : rowAt(this.groups, position).valueOrigin();
    }

    importedType(name: NameId): NodeId | null {
        const position = this.group(name, false);
        return position === null ? null : rowAt(this.groups, position).typeSite;
    }
}
