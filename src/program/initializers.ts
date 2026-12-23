import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import type { InstanceId, InstanceKey } from "../core/key.js";
import { issueCONST01 } from "../diagnostics/codes.js";
import { chargeDependency } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Declaration, DeclarationId } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { ConstantValue } from "../names/symbol.js";
import { Error, is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import type { HeaderTasks } from "../signatures/headers.js";
import { NeedConstant } from "../signatures/inputs.js";
import type { Span } from "../source/span.js";
import { ModuleConstant } from "../syntax/declaration.js";
import { valueNameRole } from "../syntax/leaves.js";
import type { Node } from "../syntax/node.js";
import { Identifier } from "../syntax/production.js";
import type { Bodies } from "./bodies.js";
import { Demand } from "./demand.js";
import { request } from "./fragments.js";
import type { ProgramRows } from "./program.js";
import type { Source } from "./translation.js";

// The incoming edge of the first declaration lies outside the cycle.
class Path {
    private active: PairIndex;
    private edges: List<NeedConstant>;

    constructor() {
        this.active = new PairIndex();
        this.edges = createList<NeedConstant>();
    }

    enter(this: mut<Path>, bindings: Bindings, edge: NeedConstant, reports: mut<Reports>): boolean {
        const depth = rowCount(this.edges);
        const start = this.active.insert(edge.constant.position, 0, depth);
        if (start === null) {
            appendRow(this.edges, edge);
            return true;
        }
        const syntax = bindings.syntax();
        const site = syntax.span(bindings.nameNode(edge.constant));
        let rest = createList<Span>();
        const first = start + 1 < depth ? rowAt(this.edges, start + 1).site : edge.site;
        for (let i = start + 2; i < depth; i += 1) appendRow(rest, syntax.span(rowAt(this.edges, i).site));
        if (start + 1 < depth) appendRow(rest, syntax.span(edge.site));
        reports.report(Finding.traced(issueCONST01, site, syntax.span(first), move(rest)));
        return false;
    }

    leave(this: mut<Path>): void {
        this.active.pop();
        popRow(this.edges);
    }
}

// Every checked request gets a root. Header inputs already have values and need no new code.
export class Initializers {
    private declarations: IdList<Declaration>;
    private sources: Arena<Source>;
    private positions: PairIndex;
    private roots: PairIndex;

    constructor() {
        this.declarations = new IdList<Declaration>();
        this.sources = new Arena<Source>();
        this.positions = new PairIndex();
        this.roots = new PairIndex();
    }

    count(): uint32 { return this.declarations.count(); }
    at(position: uint32): DeclarationId { return this.declarations.at(position); }

    root(id: DeclarationId): InstanceId {
        const position = this.roots.lookup(id.position, 0);
        if (position === null) throw new Error("Missing initializer body");
        return new Id<InstanceKey>(position);
    }

    prepare(this: mut<Initializers>, bindings: Bindings, tasks: mut<HeaderTasks>, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            if (!is<ModuleConstant>(syntax.production(bindings.definition(id)))) continue;
            tasks.number(id, this.count());
            this.declarations.append(id);
        }
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            const id = this.at(i);
            if (!this.infer(bindings, tasks, id, reports)) return false;
        }
        return !reports.hasErrors();
    }

    private infer(this: mut<Initializers>, bindings: Bindings, tasks: mut<HeaderTasks>, root: DeclarationId,
        reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        let path = new Path();
        let work = createList<NeedConstant | DeclarationId>();
        appendRow<NeedConstant | DeclarationId>(work, new NeedConstant(bindings.nameNode(root), root));
        while (rowCount(work) !== 0) {
            const next = popRow(work);
            if (is<NeedConstant>(next)) {
                const id = next.constant;
                if (tasks.term(id) !== null || this.positions.lookup(id.position, 0) !== null) continue;
                if (!path.enter(bindings, next, reports)) return false;
                appendRow<NeedConstant | DeclarationId>(work, id);
                if (!dependencies(bindings, tasks, id, work, reports)) return false;
            } else {
                path.leave();
                const need = new NeedConstant(bindings.nameNode(next), next);
                let headers = tasks.available(need);
                const source = request(bindings, headers, next, reports);
                if (source === null) return false;
                if (!tasks.resolved(syntax, next)) tasks.inferConstant(syntax, next, source.result());
                this.positions.insert(next.position, 0, this.sources.add(move(source)).position);
            }
        }
        return true;
    }

    verify(this: mut<Initializers>, headers: mut<Headers>, bodies: mut<Bodies>, group: mut<Demand>,
        rows: mut<ProgramRows>, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            const id = this.at(i);
            const position = this.positions.lookup(id.position, 0);
            if (position === null) continue;
            const source = this.sources.at(new Id<Source>(position));
            const root = group.fragment(headers, id, source.result(), reports);
            if (root === null) return false;
            this.roots.insert(id.position, 0, root.position);
        }
        const count = group.count();
        if (count === 0) return true;
        for (let i: uint32 = 0; i < count; i += 1) {
            const position = this.positions.lookup(group.at(i).position, 0);
            if (position === null) throw new Error("Missing checked expression");
            const source = this.sources.at(new Id<Source>(position));
            if (!bodies.fragment(headers, group, source, rows, reports)) return false;
        }
        return bodies.verifyRequests(headers, group, rows, reports);
    }
}

// A typed reference supplies its type immediately. Its value is needed only if execution reaches it.
function dependencies(bindings: Bindings, tasks: HeaderTasks, id: DeclarationId,
    work: mut<List<NeedConstant | DeclarationId>>, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    const node = bindings.definition(id);
    const data = syntax.production(node);
    if (!is<ModuleConstant>(data)) throw new Error("Expected a module declaration");
    const first = data.value.of(node).position;
    const end = bindings.extent(id);
    if (!reports.admitWork(chargeDependency, end - first, syntax.span(node))) return false;
    for (let i = end; i > first; i -= 1) {
        const site = new Id<Node>(i - 1);
        const part = syntax.production(site);
        if (!is<Identifier>(part) || !part.role.same(valueNameRole)) continue;
        const value = bindings.value(site);
        if (!is<ConstantValue>(value) || tasks.resolved(syntax, value.owner)) continue;
        appendRow<NeedConstant | DeclarationId>(work, new NeedConstant(site, value.owner));
    }
    return true;
}
