import type { Body } from "../../../core/bodies/body.js";
import { slotOf, type Verified } from "../../../core/bodies/verified.js";
import type { Frame } from "../../../core/bodies/release.js";
import type { LoanNodes } from "../../loans/nodes.js";
import type { Origin } from "../../../core/storage/origin.js";
import type { Field, Requirement } from "../../../core/storage/layout.js";
import { CallScope, Invocations, type Reached } from "./invocations.js";
import type { Input } from "../../../core/storage/signature.js";
import type { ExternalId, InstanceKey } from "../../../core/storage/key.js";
import { Driver } from "../../rows/driver.js";
import { Graph } from "../../../base/order/graph.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Id } from "../../../base/identity/id.js";
import {
    type borrow,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import type { ModuleId } from "../../../source/project.js";
import { LoanFlow, LoanScope } from "../../loans/flow.js";
import { BodyList } from "../../rows/body-list.js";
import { Entry } from "../../rows/boundary.js";
import { type Program, type SourceSite, siteOf } from "../../rows/program.js";
import { kindCallable, kindInterface } from "../../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import { Outside } from "../../types/outside.js";
import { CapturePart, DeliveryPart, ImplementationPart, TypeContents } from "../../types/type-contents.js";
import { TypeNames } from "../../types/public-names.js";
import { type Demand, DemandGraph, type DemandIndex } from "../../rows/demand.js";
import { storage, StorageScope, type StorageUses } from "./storage.js";
import { Dispatch } from "./dispatch.js";
import { SelectedEnds } from "./ends.js";
import { Failures } from "./failures.js";
import { Context } from "./cycles.js";
import { Discovery, SelectedKernels } from "./demand.js";

export class ById implements ImplicitlyCopyable {
    readonly entry: Id<Entry>;
    constructor(entry: Id<Entry>) {
        this.entry = entry;
    }
}

export class ByName implements ImplicitlyCopyable {
    readonly root: ModuleId;
    readonly name: string;
    constructor(root: ModuleId, name: owned<string>) {
        this.root = root;
        this.name = name;
    }
}

export type Choice = ById | ByName;

export class SelectionIssue implements ImplicitlyCopyable {
    // Only an entry lookup has a choice position. A demand failure belongs
    // to the requesting package call, with the failed operation related.
    readonly position: uint32 | null;
    readonly reason: string;

    readonly site: SourceSite | null;
    readonly related: SourceSite | null;

    constructor(position: uint32 | null, reason: owned<string>, site: SourceSite | null, related: SourceSite | null) {
        this.site = site;
        this.related = related;
        this.position = position;
        this.reason = reason;
    }
}

// Demand records the operation that selected each body. Walk only that
// chain. A callback or recursive call may have many unrelated callers.
function locatedIssue(
    graph: DemandGraph,
    index: DemandIndex,
    origin: Origin,
    source: uint32 | null,
    reason: string,
): SelectionIssue {
    const failed = siteOf(graph.program, origin);
    const owner =
        rowCount(graph.entries) === 0
            ? failed.instance
            : graph.program.module(rowAt(graph.entries, 0).root).packageInstance;
    let body = source;
    if (failed.instance !== owner) {
        while (body !== null) {
            const cause = index.cause(body);
            if (cause === null) {
                break;
            }
            const row = rowAt(graph.rows, cause);
            const caller = siteOf(graph.program, row.origin);
            if (caller.instance === owner) {
                return new SelectionIssue(null, reason, caller, failed);
            }
            body = row.body;
        }
    }
    return new SelectionIssue(null, reason, failed, null);
}

// A hidden payload contributes only at a selected construction. A value that
// can also arrive from outside has no such closed list of constructions.
function duties(
    program: Program,
    bodies: BodyList,
    contents: TypeContents,
    index: DemandIndex,
    outside: Outside,
): Uint32Vector {
    const count = program.types.count();
    let marks = zeros(count);
    let owners = new Graph(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        const type = new Id<TypeRow>(i);
        if (program.types.open(type)) {
            continue;
        }
        const kind = program.types.kind(type);
        const hidden = kind.same(kindCallable) || kind.same(kindInterface);
        if (hidden ? outside.gives(type) : contents.directDuty(type)) {
            marks.replace(i, 1);
        }
        for (let cursor = contents.first(type); cursor !== 0; cursor = contents.next(cursor)) {
            const edge = contents.edge(cursor);
            const path = edge.path;
            if (!edge.owned && !is<DeliveryPart>(path)) {
                continue;
            }
            if (is<CapturePart>(path) && !index.body(bodies.closure(path.closure))) {
                continue;
            }
            if (is<ImplementationPart>(path) && !index.ownsDelivery(path.delivery)) {
                continue;
            }
            owners.connect(edge.type.position, i);
        }
    }
    owners.spread(marks);
    return move(marks);
}

function selectedExternal(index: DemandIndex, id: ExternalId | null): ExternalId | null {
    return id !== null && index.external(id) ? id : null;
}

function selectedDriver(roots: Driver, index: DemandIndex, executor: Reached): Driver {
    return new Driver(
        index.driver,
        executor.any() ? roots.executor : null,
        selectedExternal(index, roots.host),
        selectedExternal(index, roots.claim),
    );
}

// A wake may run and end on a foreign thread without a caller executor.
// Check the final graph, including all selected callable suppliers and ends.
function wakeIssue(program: Program, index: DemandIndex, executor: Reached): string | null {
    const frame = index.driver.frame;
    if (frame === null) {
        return null;
    }
    const result = program.instance(frame).signature.result;
    const field = program.types.fieldPosition(result, "wake");
    if (field === null) {
        return "Missing frame wake";
    }
    const wake = program.types.argument(result, field);
    return executor.value(wake) || executor.release(wake) ? "Frame wake requires an executor" : null;
}

// Both marks seed escape. Only direct frame members keep the second mark
// when towardsOrigins adds the remaining origins.
const escaping: uint32 = 1;
const suspended: uint32 = 2;

function frameStorage(code: Verified, frame: Frame, nodes: LoanNodes, body: uint32, marks: mut<Uint32Vector>): void {
    const offer = frame.ready;
    if (offer !== null) {
        marks.replace(nodes.slot(body, offer), suspended);
    }
    const outstanding = frame.outstanding;
    if (outstanding !== null) {
        marks.replace(nodes.slot(body, outstanding), suspended);
    }
    for (let i: uint32 = 0; i < frame.live.count; i += 1) {
        const item = code.livePlace(code.at(frame.live, i));
        const slot = slotOf(code, item.place);
        if (slot !== null) {
            marks.replace(nodes.slot(body, slot), suspended);
        }
        for (let j: uint32 = 0; j < item.indices.count; j += 1) {
            marks.replace(nodes.slot(body, code.at(item.indices, j)), suspended);
        }
        for (let j: uint32 = 0; j < item.supports.count; j += 1) {
            const right = code.support(code.at(item.supports, j));
            const backing = slotOf(code, right.backing);
            if (backing !== null) {
                marks.replace(nodes.slot(body, backing), suspended);
            }
        }
    }
}

export class LoanLifetimes {
    private readonly marks: Uint32Vector;

    constructor(program: Program, bodies: BodyList, index: DemandIndex, loans: LoanFlow) {
        const nodes: borrow<LoanNodes> = loans.nodes;
        let marks = zeros(nodes.count());
        marks.replace(nodes.outside, escaping);
        for (let i: uint32 = 0; i < program.rows.fields.count(); i += 1) {
            marks.replace(nodes.field(new Id<Field>(i)), escaping);
        }
        for (let i: uint32 = 0; i < bodies.count; i += 1) {
            if (!index.body(i)) {
                continue;
            }
            marks.replace(nodes.slots.result(program, bodies, i), escaping);
            const code = bodies.code(program, i);
            const form = bodies.form(program, i);
            if (form.waits || form.yields) {
                for (let j: uint32 = 0; j < code.body.captures.count; j += 1) {
                    const slot = code.body.at(code.body.captures, j);
                    marks.replace(nodes.slot(i, slot), escaping);
                }
            }
            for (let j: uint32 = 0; j < code.frameRowCount(); j += 1) {
                frameStorage(code, code.frameRow(new Id<Frame>(j)), nodes, i, marks);
            }
        }
        loans.towardsOrigins(marks, zeros(loans.edgeCount()));
        this.marks = move(marks);
    }

    suspended(node: uint32): boolean {
        return this.marks.at(node) === suspended;
    }

    escapes(node: uint32): boolean {
        return this.marks.at(node) !== 0;
    }
}

export class Facts {
    private readonly order: Uint32Vector;
    private readonly ordered: uint32;
    private reads: Uint32Vector;

    readonly entries: List<Entry>;
    readonly demand: List<Demand>;
    readonly index: DemandIndex;
    readonly contents: TypeContents;
    readonly bodies: BodyList;
    readonly loans: LoanFlow;
    readonly lifetimes: LoanLifetimes;
    readonly outside: Outside;
    readonly dispatch: Dispatch;
    readonly storage: StorageUses;
    readonly failures: Failures;
    readonly ends: SelectedEnds;
    readonly names: TypeNames;
    readonly kernels: SelectedKernels;
    readonly attributes: List<uint32>;
    private readonly obligations: Uint32Vector;

    readonly issue: SelectionIssue | null;
    readonly driver: Driver;
    private readonly executor: Reached;
    private readonly programThread: Uint32Vector;

    readonly explicitFrames: boolean;

    constructor(program: Program, entries: owned<List<Entry>>, explicitFrames: boolean) {
        this.explicitFrames = explicitFrames;
        const bodies = new BodyList(program);
        const contents = new TypeContents(program);
        let kernels = new SelectedKernels();
        let attributes = createList<uint32>();
        const context = new Context(program, bodies, contents);
        let demand = createList<Demand>();
        let discovery = new Discovery(demand, context);
        discovery.roots(context, entries);
        discovery.kernels(context, kernels);
        let index: DemandIndex;
        let outside: Outside;
        let dispatch: Dispatch;
        let executor: Reached;
        let order = new Uint32Vector(bodies.instances);
        let ordered: uint32;
        // Keep the graph from the final round. Each additional round closes new job or launch requests.
        while (true) {
            index = discovery.selected(context, entries);
            outside = new Outside(program, bodies, contents, index);
            dispatch = new Dispatch(program, bodies, index);
            const scope = new CallScope(bodies, contents, dispatch, outside, true);
            const calls = new Invocations(program, scope, index, null);
            executor = calls.executorDemand();
            const first = discovery.jobs.count();
            discovery.jobs.close(context, index, dispatch, executor);
            if (discovery.admit(context, first)) {
                continue;
            }
            if (!discovery.driver(context, entries, executor, outside)) {
                ordered = calls.inputOrder(bodies.instances, order);
                break;
            }
        }
        this.order = move(order);
        this.ordered = ordered;
        this.reads = zeros((program.rows.inputs.count() >> 5) + 1);
        discovery.attributes(program, attributes);
        const graph = new DemandGraph(program, entries, demand);
        const job = discovery.jobs.issue;
        const source = job ?? discovery.requests.site;
        const reason =
            job === null
                ? discovery.requests.reason
                : discovery.jobs.missingWorker
                  ? "Missing driver worker"
                  : "Unresolved fresh job supplier";
        if (reason !== null && source !== null) {
            this.issue = locatedIssue(graph, index, source.origin, source.body, reason);
        } else {
            const wake = wakeIssue(program, index, executor);
            const frame = index.driver.frame;
            this.issue =
                wake === null || frame === null
                    ? null
                    : locatedIssue(graph, index, program.instance(frame).origin, bodies.instance(frame), wake);
        }
        this.attributes = move(attributes);
        this.demand = move(demand);
        this.names = new TypeNames(program, entries);
        this.executor = move(executor);
        let tied = zeros(bodies.count);
        for (let i: uint32 = 0; i < program.rows.programThread.count(); i += 1) {
            tied.replace(program.rows.programThread.at(i), 1);
        }
        this.programThread = move(tied);
        this.driver = selectedDriver(program.driverRoots, index, this.executor);
        const scope = new LoanScope(bodies, outside, index);
        const loans = new LoanFlow(program, scope);
        const inputs = new StorageScope(scope, loans, dispatch);
        const backing = storage(program, inputs);
        const ends = new SelectedEnds(context, inputs, backing);
        this.storage = move(backing);
        this.failures = new Failures(context, index, dispatch, outside, ends);
        this.ends = move(ends);
        this.dispatch = move(dispatch);
        this.obligations = duties(program, bodies, contents, index, outside);
        this.lifetimes = new LoanLifetimes(program, bodies, index, loans);
        this.loans = move(loans);
        this.outside = move(outside);
        this.index = move(index);
        this.kernels = move(kernels);
        this.contents = move(contents);
        this.bodies = move(bodies);
        this.entries = move(entries);
    }

    // Follow the same first-demand chain as for a missing job supplier or driver.
    providerIssue(program: Program, demand: Demand, reason: string): SelectionIssue {
        const graph = new DemandGraph(program, this.entries, this.demand);
        return locatedIssue(graph, this.index, demand.origin, demand.body, reason);
    }

    publicationOrder(rank: uint32): uint32 {
        return rank < this.order.count() ? this.order.at(rank) : rank;
    }

    // Each concrete signature owns distinct input rows, including its receiver.
    recordRead(this: mut<Facts>, rank: uint32, input: Id<Input>): void {
        if (rank < this.ordered) {
            const word = input.position >> 5;
            const bit: uint32 = 1 << (input.position & 31);
            const old = this.reads.at(word);
            this.reads.replace(word, old | bit);
        }
    }

    readsInput(input: Id<Input>): boolean {
        const bit: uint32 = 1 << (input.position & 31);
        return (this.reads.at(input.position >> 5) & bit) !== 0;
    }

    // Includes calls and cleanup. An executor loan alone does not tie a body to the program thread.
    needsProgramThread(body: uint32): boolean {
        return this.programThread.at(body) !== 0;
    }
    needsExecutor(body: uint32): boolean {
        return this.executor.body(body);
    }
    needsExecutorValue(type: TypeId): boolean {
        return this.executor.value(type);
    }
    needsExecutorExternal(id: ExternalId): boolean {
        return this.executor.external(id);
    }
    needsExecutorRequirement(id: Id<Requirement>): boolean {
        return this.executor.requirement(id);
    }
    needsExecutorRelease(type: TypeId): boolean {
        return this.executor.release(type);
    }
    indirectCaller(body: uint32): boolean {
        return this.dispatch.indirectCaller(body);
    }
    endWork(type: TypeId): boolean {
        return this.ends.visible(type);
    }
    environmentFree(type: TypeId): boolean {
        return this.ends.environmentFree(type);
    }
    hasDuty(type: TypeId): boolean {
        return this.obligations.at(type.position) !== 0;
    }
}

function resolve(program: Program, choice: Choice, position: uint32): Entry | SelectionIssue {
    if (is<ById>(choice)) {
        if (choice.entry.position >= program.entries()) {
            return new SelectionIssue(position, "InvalidId", null, null);
        }
        return program.entry(choice.entry.position);
    }
    if (!program.libraryRoot(choice.root)) {
        return new SelectionIssue(position, "InvalidRoot", null, null);
    }
    let found: Entry | null = null;
    for (let i: uint32 = 0; i < program.entries(); i += 1) {
        const row = program.entry(i);
        if (!row.root.same(choice.root)) {
            continue;
        }
        if (row.name !== choice.name) {
            continue;
        }
        if (found !== null && !found.instance.same(row.instance)) {
            return new SelectionIssue(position, "Ambiguous", null, null);
        }
        found = row;
    }
    if (found !== null) {
        return found;
    }
    return new SelectionIssue(position, "Missing", null, null);
}

export function entriesOf(program: Program, choices: List<Choice>): List<Entry> | SelectionIssue {
    let entries = createList<Entry>();
    const main = program.main;
    if (main !== null) {
        if (rowCount(choices) !== 0) {
            return new SelectionIssue(null, "ApplicationChoices", null, null);
        }
        const instance = program.instance(main);
        appendRow(entries, new Entry(instance.module, instance.name, main, instance.origin));
    } else {
        if (rowCount(choices) === 0) {
            return new SelectionIssue(null, "NoLibraryEntry", null, null);
        }
        for (let i: uint32 = 0; i < rowCount(choices); i += 1) {
            const entry = resolve(program, rowAt(choices, i), i);
            if (is<SelectionIssue>(entry)) {
                return entry;
            }
            for (let j: uint32 = 0; j < i; j += 1) {
                const prior = rowAt(entries, j);
                if (prior.root.same(entry.root) && prior.name === entry.name) {
                    return new SelectionIssue(i, "Repeated", null, null);
                }
            }
            appendRow(entries, entry);
        }
    }
    return move(entries);
}

// A node can have both callers in the program and callers that supply an unknown loan.
export function loanBoundaries(program: Program, selected: Facts): Uint32Vector {
    const nodes: borrow<LoanNodes> = selected.loans.nodes;
    let result = zeros(nodes.count());
    result.replace(nodes.outside, 1);
    for (let i: uint32 = 0; i < selected.bodies.instances; i += 1) {
        if (!selected.index.entry(new Id<InstanceKey>(i))) {
            continue;
        }
        const body: borrow<Body> = selected.bodies.code(program, i).body;
        for (let j: uint32 = 0; j < body.inputs.count; j += 1) {
            result.replace(nodes.slot(i, body.at(body.inputs, j)), 1);
        }
    }
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (program.types.open(type) || !selected.outside.gives(type)) {
            continue;
        }
        const fields = program.fieldsOf(type);
        if (fields !== null) {
            for (let j: uint32 = 0; j < fields.count; j += 1) {
                result.replace(nodes.field(program.at(fields, j)), 1);
            }
        }
    }
    return move(result);
}
