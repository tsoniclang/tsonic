import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Graph } from "../../../base/order/graph.js";
import type { InstanceKey } from "../../../core/storage/key.js";
import { type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import type { ProviderPlan, ProviderUse } from "./providers.js";

export class ProviderIssue {
    readonly reason: string;
    readonly uses: List<ProviderUse>;

    constructor(reason: string, uses: owned<List<ProviderUse>>) {
        this.reason = reason;
        this.uses = move(uses);
    }
}

// A use marks a transition to another runtime implementation. An ordinary
// edge just continues the current implementation through a checked helper.
class Dependency implements ImplicitlyCopyable {
    readonly from: uint32;
    readonly to: uint32;
    readonly use: uint32 | null;

    constructor(from: uint32, to: uint32, use: uint32 | null) {
        this.from = from;
        this.to = to;
        this.use = use;
    }
}

export class Paths {
    private dependencies: List<Dependency>;
    private failure: string | null;
    private refused: ProviderUse | null;
    current: uint32 | null;

    constructor() {
        this.dependencies = createList<Dependency>();
        this.failure = null;
        this.refused = null;
        this.current = null;
    }

    add(this: mut<Paths>, to: uint32, use: uint32 | null): void {
        const from = this.current;
        if (from !== null) appendRow(this.dependencies, new Dependency(from, to, use));
    }

    reject(this: mut<Paths>, reason: string, use: ProviderUse): void {
        if (this.failure !== null) return;
        this.failure = reason;
        this.refused = use;
    }

    issue(plan: ProviderPlan, rows: uint32): ProviderIssue | null {
        const failure = this.failure;
        const refused = this.refused;
        if (failure !== null && refused !== null) {
            let uses = createList<ProviderUse>();
            appendRow(uses, refused);
            return new ProviderIssue(failure, move(uses));
        }
        if (plan.count() === 0) return null;
        let graph = new Graph(rows);
        // Graph prepends links. Insert backwards to visit in discovery order.
        for (let i = rowCount(this.dependencies); i > 0; i -= 1) {
            const edge = rowAt(this.dependencies, i - 1);
            graph.connect(edge.from, edge.to);
        }
        let walk = new Walk(plan.count());
        for (let i: uint32 = 0; i < rowCount(this.dependencies); i += 1) {
            const edge = rowAt(this.dependencies, i);
            const use = edge.use;
            if (use === null) continue;
            const issue = walk.visit(plan, graph, this.dependencies, use, edge.to);
            if (issue !== null) return move(issue);
        }
        return null;
    }
}

// Part 24 §2. Frames for ordinary helpers carry the same contract as
// their parent. Only entering a runtime provision extends the active path.
class Walk {
    private identities: PairIndex;
    private active: Uint32Vector;
    private complete: Uint32Vector;
    private visited: PairIndex;
    private path: Uint32Vector;
    private edges: Uint32Vector;
    private depth: Uint32Vector;

    constructor(contracts: uint32) {
        this.identities = new PairIndex();
        this.active = zeros(contracts);
        this.complete = zeros(contracts);
        this.visited = new PairIndex();
        this.path = new Uint32Vector(contracts);
        this.edges = new Uint32Vector(0xffff_ffff);
        this.depth = new Uint32Vector(contracts);
    }

    // A source and an external may have the same row number. Repeated uses
    // of the same contract share the first use as their graph identity.
    private key(this: mut<Walk>, plan: ProviderPlan, use: uint32): uint32 {
        const contract = plan.at(use).contract;
        if (is<Id<InstanceKey>>(contract)) return this.identities.insert(contract.position, 1, use) ?? use;
        return this.identities.insert(contract.position, 0, use) ?? use;
    }

    private cycle(plan: ProviderPlan, first: uint32, closing: uint32): ProviderIssue {
        let chain = createList<ProviderUse>();
        for (let i = first; i < this.path.count(); i += 1) appendRow(chain, plan.at(this.path.at(i)));
        appendRow(chain, plan.at(closing));
        return new ProviderIssue("Cycle", move(chain));
    }

    private enter(this: mut<Walk>, graph: Graph, owner: uint32, use: uint32, to: uint32): void {
        if (this.complete.at(owner) !== 0) return;
        this.path.append(use);
        this.depth.append(this.edges.count());
        this.active.replace(owner, this.path.count());
        this.follow(graph, owner, to);
    }

    private follow(this: mut<Walk>, graph: Graph, owner: uint32, to: uint32): void {
        if (this.visited.insert(owner, to, 0) === null) this.edges.append(graph.first(to));
    }

    visit(this: mut<Walk>, plan: ProviderPlan, graph: Graph, dependencies: List<Dependency>,
        root: uint32, to: uint32): ProviderIssue | null {
        const firstOwner = this.key(plan, root);
        this.enter(graph, firstOwner, root, to);
        while (this.edges.count() !== 0) {
            const top = this.path.count() - 1;
            const parent = this.path.at(top);
            const owner = this.key(plan, parent);
            const cursor = this.edges.pop();
            if (cursor === 0) {
                if (this.depth.at(top) === this.edges.count()) {
                    this.depth.pop();
                    this.path.pop();
                    this.active.replace(owner, 0);
                    this.complete.replace(owner, 1);
                }
                continue;
            }
            this.edges.append(graph.next(cursor));
            const target = graph.target(cursor);
            const use = rowAt(dependencies, rowCount(dependencies) - cursor).use;
            if (use === null) this.follow(graph, owner, target);
            else {
                const contract = this.key(plan, use);
                const first = this.active.at(contract);
                if (first !== 0) return this.cycle(plan, first - 1, use);
                this.enter(graph, contract, use, target);
            }
        }
        return null;
    }
}
