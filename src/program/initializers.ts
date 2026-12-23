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
import { type borrow, Error, is, move, type owned, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import type { HeaderTasks } from "../signatures/headers.js";
import { NeedConstant } from "../signatures/inputs.js";
import type { Span } from "../source/span.js";
import { ModuleConstant } from "../syntax/declaration.js";
import { valueNameRole } from "../syntax/leaves.js";
import type { Node, NodeId } from "../syntax/node.js";
import { Identifier } from "../syntax/production.js";
import type { Bodies } from "./bodies.js";
import type { Intact } from "./intact.js";
import { Demand } from "./demand.js";
import type { Bounds } from "../typing/bounds.js";
import { Activations } from "./activations.js";
import { type Applied, Requests } from "./requests.js";
import type { ProgramRows } from "./program.js";
import { request, type Source } from "./translation.js";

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

    block(failed: mut<PairIndex>): void {
        for (let i: uint32 = 0; i < rowCount(this.edges); i += 1) {
            failed.insert(rowAt(this.edges, i).constant.position, 0, 0);
        }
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
    private failed: PairIndex;
    private roots: PairIndex;
    private operands: Requests;
    private sites: PairIndex;

    constructor() {
        this.declarations = new IdList<Declaration>();
        this.sources = new Arena<Source>();
        this.positions = new PairIndex();
        this.failed = new PairIndex();
        this.roots = new PairIndex();
        this.operands = new Requests(0);
        this.sites = new PairIndex();
    }

    count(): uint32 { return this.declarations.count(); }
    position(node: NodeId, group: uint32): uint32 | null { return this.sites.lookup(node.position, group); }

    application(position: uint32): Applied | null {
        return position < this.count() ? null : this.operands.at(position).application;
    }

    caller(site: NodeId): NodeId | null { return this.operands.caller(site); }
    end(): uint32 { return this.operands.end(); }

    at(position: uint32): DeclarationId {
        if (position < this.count()) return this.declarations.at(position);
        return this.operands.at(position).owner;
    }

    site(bindings: Bindings, position: uint32): NodeId {
        if (position < this.count()) return bindings.nameNode(this.at(position));
        return this.operands.at(position).site;
    }

    early(this: mut<Initializers>, id: DeclarationId, source: owned<Source>): void {
        this.declarations.append(id);
        this.positions.insert(id.position, 0, this.sources.add(move(source)).position);
    }

    checked(position: uint32, bounds: Bounds, reports: mut<Reports>): boolean {
        if (position >= this.count()) return true;
        const id = this.positions.lookup(this.at(position).position, 0);
        return id === null || bounds.check(this.sources.at(new Id<Source>(id)).rows(), reports);
    }

    private source(id: DeclarationId): borrow<Source, this> {
        const position = this.positions.lookup(id.position, 0);
        if (position === null) throw new Error("Missing checked expression");
        return this.sources.at(new Id<Source>(position));
    }

    root(index: uint32): InstanceId {
        if (index >= this.count()) return this.operands.at(index).root;
        const position = this.roots.lookup(this.at(index).position, 0);
        if (position === null) throw new Error("Missing initializer body");
        return new Id<InstanceKey>(position);
    }

    refused(id: DeclarationId): boolean { return this.failed.lookup(id.position, 0) !== null; }

    // Only a successfully typed declaration can lend its prerequisite view.
    remaining(bindings: Bindings): NeedConstant | null {
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            const id = this.at(i);
            if (this.positions.lookup(id.position, 0) !== null) return new NeedConstant(bindings.nameNode(id), id);
        }
        return null;
    }

    // After a finding only what is still intact gets a request.
    prepare(this: mut<Initializers>, bindings: Bindings, tasks: mut<HeaderTasks>, intact: Intact | null,
        reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            if (!is<ModuleConstant>(syntax.production(bindings.definition(id)))) continue;
            tasks.number(id, this.count());
            this.declarations.append(id);
            if (intact !== null && !intact.whole(id)) this.failed.insert(id.position, 0, 0);
        }
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            const id = this.at(i);
            if (this.refused(id)) continue;
            if (!this.infer(bindings, tasks, id, reports)) return false;
        }
        return !reports.stopped();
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
                if (this.refused(id) || !path.enter(bindings, next, reports)) {
                    path.block(this.failed);
                    return !reports.stopped();
                }
                appendRow<NeedConstant | DeclarationId>(work, id);
                if (!dependencies(bindings, tasks, id, work, reports)) return false;
            } else {
                const need = new NeedConstant(bindings.nameNode(next), next);
                let headers = tasks.available(need);
                const source = request(bindings, headers, next, reports);
                if (source === null) {
                    path.block(this.failed);
                    return !reports.stopped();
                }
                path.leave();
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
            const root = group.fragment(id, source.result());
            this.roots.insert(id.position, 0, root.position);
        }
        const count = group.count();
        let operands = new Requests(this.count());
        let keys = new Activations();
        for (let i: uint32 = 0; i < count; i += 1) {
            const id = group.at(i);
            operands.collect(group, id, this.source(id).rows());
            if (bodies.applied() && !keys.read(headers, this.source(id).rows(), null, group.bindings, reports)) return false;
        }
        if (!bodies.requests(headers, group, operands, keys, reports)) return false;
        this.operands = move(operands);
        if (group.count() === 0) return true;
        for (let i: uint32 = 0; i < count; i += 1) {
            const source = this.source(group.at(i));
            if (!bodies.fragment(headers, group, source, rows, reports)) return false;
        }
        for (let i = this.count(); i < this.end(); i += 1) {
            const input = this.operands.at(i);
            const applied = input.application;
            if (applied !== null) {
                this.sites.insert(input.site.position, applied.first + 1, i);
                if (!bodies.appliedOperand(headers, group, input, rows, reports)) return false;
                continue;
            }
            this.sites.insert(input.site.position, 0, i);
            const data = this.positions.lookup(input.owner.position, 0);
            const first = group.arrows.count();
            const body = data === null
                ? input.lower(headers, group, bodies.source(input.owner).rows(), rows.constants, reports)
                : input.lower(headers, group, this.source(input.owner).rows(), rows.constants, reports);
            if (body === null) return false;
            bodies.operand(first, move(body));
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
