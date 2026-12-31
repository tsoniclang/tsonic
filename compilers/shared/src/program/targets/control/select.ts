import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import type { Body } from "../../../core/bodies/body.js";
import { FunctionValue } from "../../../core/bodies/expressions.js";
import type { Child } from "../../../core/bodies/links.js";
import { type BodyStamps, ExpressionRef } from "../../../core/bodies/structure.js";
import type { ClosureId, ClosureKey, InstanceKey, ModuleConstantId } from "../../../core/storage/key.js";
import type { Field } from "../../../core/storage/layout.js";
import { Input } from "../../../core/storage/signature.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import { type Assembly, type Program } from "../../rows/program.js";
import { type Choice, entriesOf, Facts, SelectionIssue } from "../selection/facts.js";
import type { DeviceEnvironment } from "../selection/demand.js";
import { Suppliers } from "../selection/suppliers.js";
import { TaskFields } from "../selection/task-fields.js";
import { ReadyTasks } from "../selection/ready.js";
import { Device, type Domain, Host, type SelectedBody } from "./bodies.js";
import { Frames } from "./frames.js";
import { Observations } from "./observations.js";
import { publishBody } from "./publication.js";

export { ById, ByName, type Choice, SelectionIssue } from "../selection/facts.js";
export type { Entry } from "../../rows/boundary.js";
export type { Demand, Subject, Source } from "../../rows/demand.js";
export type { DeviceCapture, DeviceEnvironment, DeviceSupplier, SelectedKernels } from "../selection/demand.js";

function key(domain: Domain): uint32 {
    return is<Host>(domain) ? 0 : 1;
}

function include(positions: mut<PairIndex>, id: ClosureId): void {
    const next = positions.count();
    positions.insert(id.position, 0, next);
}

// A closed capture signature belongs to the closure. A body number also
// distinguishes device bindings and would duplicate or omit environments.
class Environments {
    private readonly positions: PairIndex;
    private readonly rows: List<List<Input>>;

    constructor(program: Program, facts: Facts, bodies: List<SelectedBody>) {
        let positions = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(bodies); i += 1) {
            const body = rowAt(bodies, i);
            const id = body.id;
            if (is<Id<ClosureKey>>(id)) {
                include(positions, id);
            }
            // Ordinary closures already have host code. A device-only
            // function value can be constructed without any invocation.
            if (program.kernels.exclusive.count() !== 0 && is<Host>(body.domain)) {
                const proof = is<Id<ClosureKey>>(id) ? facts.bodies.closure(id) : facts.bodies.instance(id);
                const tree = facts.bodies.code(program, proof).body.structure();
                for (let j: uint32 = 0; j < rowCount(tree.expressions); j += 1) {
                    const row = rowAt(tree.expressions, j);
                    if (is<FunctionValue<Child>>(row.kind)) {
                        const fn = row.kind.functionId;
                        if (is<Id<ClosureKey>>(fn) && body.expression(new ExpressionRef(body.owner, j)).reachable) {
                            include(positions, fn);
                        }
                    }
                }
            }
        }
        const layouts: borrow<List<DeviceEnvironment>> = facts.kernels.environments;
        for (let i: uint32 = 0; i < rowCount(layouts); i += 1) {
            const nested = rowAt(layouts, i).closure;
            if (nested !== null) {
                include(positions, nested);
            }
        }
        let rows = createList<List<Input>>();
        for (let i: uint32 = 0; i < positions.count(); i += 1) {
            const body: borrow<Body> = program.closure(new Id<ClosureKey>(positions.leftAt(i))).code.body;
            let fields = createList<Input>();
            for (let j: uint32 = 0; j < body.captures.count; j += 1) {
                const slot = body.slot(body.at(body.captures, j));
                appendRow(fields, new Input(slot.type, slot.content));
            }
            appendRow(rows, move(fields));
        }
        this.positions = move(positions);
        this.rows = move(rows);
    }

    fields(id: ClosureId): borrow<List<Input>, this> {
        const at = this.positions.lookup(id.position, 0);
        if (at === null) {
            throw new Error("Closure environment was not selected");
        }
        return rowAt(this.rows, at);
    }
}

export class Selection {
    readonly facts: Facts;
    private readonly positions: PairIndex;
    private readonly rows: List<SelectedBody>;
    private readonly frames: Frames;
    private readonly environments: Environments;

    private readonly independent: PairIndex;

    constructor(
        program: Program,
        facts: owned<Facts>,
        bodies: owned<List<SelectedBody>>,
        independent: owned<PairIndex>,
    ) {
        this.independent = move(independent);
        let positions = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(bodies); i += 1) {
            const row = rowAt(bodies, i);
            const number = row.number;
            const reached = is<Host>(row.domain)
                ? number < facts.bodies.count
                    ? facts.index.body(number)
                    : facts.kernels.hostInstance(number) !== null
                : number < facts.kernels.devices.count();
            if (!reached || positions.insert(number, key(row.domain), i) !== null) {
                throw new Error("Invalid or duplicate selected body");
            }
        }
        this.positions = move(positions);
        this.frames = new Frames(program, facts.bodies);
        this.environments = new Environments(program, facts, bodies);
        this.facts = move(facts);
        this.rows = move(bodies);
    }

    independentInput(body: uint32, position: uint32): boolean {
        return this.independent.lookup(body + 1, position) !== null;
    }

    independentField(field: Id<Field>): boolean {
        return this.independent.lookup(0, field.position) !== null;
    }

    frameCircle(body: uint32): uint32 | null {
        return this.frames.circle(body);
    }

    environment(id: ClosureId): borrow<List<Input>, this> {
        return this.environments.fields(id);
    }

    constantLoanEscapes(id: ModuleConstantId): boolean {
        return this.facts.lifetimes.escapes(this.facts.loans.nodes.constant(id));
    }

    body(number: uint32, domain: Domain): borrow<SelectedBody, this> {
        const index = this.positions.lookup(number, key(domain));
        if (index === null) {
            throw new Error("Body was not selected in this domain");
        }
        return rowAt(this.rows, index);
    }
}

function recordReads(program: Program, facts: mut<Facts>, rank: uint32, body: SelectedBody): void {
    const id = body.id;
    if (!is<Id<InstanceKey>>(id) || body.canSuspend) {
        return;
    }
    const inputs = program.instance(id).signature.inputs;
    const receiver = body.signature.receiver;
    const offset: uint32 = receiver === null ? 0 : 1;
    for (let i: uint32 = 0; i < inputs.count; i += 1) {
        const ref = receiver !== null && i === 0 ? receiver : rowAt(body.signature.parameters, i - offset);
        if (body.binding(ref).storage.readOnlyInput) {
            facts.recordRead(rank, program.at(inputs, i));
        }
    }
}

function publish(program: Program, facts: owned<Facts>, stamps: mut<BodyStamps>): Selection | SelectionIssue {
    const ready = new ReadyTasks(program, facts.bodies);
    const suppliers = new Suppliers(program, facts);
    const issue = suppliers.kernels.issue;
    if (issue !== null) {
        return issue;
    }
    const fields = new TaskFields(program, facts);
    let rows = createList<SelectedBody>();
    for (let pass: uint32 = 0; pass < 2; pass += 1) {
        const domain: Domain = pass === 0 ? new Host() : new Device();
        const count = pass === 0 ? facts.bodies.count + facts.kernels.additionalHosts() : facts.kernels.devices.count();
        for (let rank: uint32 = 0; rank < count; rank += 1) {
            const i = pass === 0 ? facts.publicationOrder(rank) : rank;
            if (pass === 0 && i < facts.bodies.count && !facts.index.body(i)) {
                continue;
            }
            const view = new Observations(program, facts, i, domain, stamps.next());
            const body = publishBody(view, ready, suppliers, fields, facts.storage);
            if (is<SelectionIssue>(body)) {
                return body;
            }
            if (pass === 0 && rank < facts.bodies.instances) {
                recordReads(program, facts, rank, body);
            }
            appendRow(rows, move(body));
        }
    }
    const independent = suppliers.independent(program, facts);
    return new Selection(program, move(facts), move(rows), move(independent));
}

function selectedWith(
    assembly: mut<Assembly>,
    choices: List<Choice>,
    explicitFrames: boolean,
): Selection | SelectionIssue {
    const entries = entriesOf(assembly.program, choices);
    if (is<SelectionIssue>(entries)) {
        return entries;
    }
    const facts = new Facts(assembly.program, move(entries), explicitFrames);
    const issue = facts.issue;
    if (issue !== null) {
        return issue;
    }
    return publish(assembly.program, move(facts), assembly.stamps);
}

export function select(assembly: mut<Assembly>, choices: List<Choice>): Selection | SelectionIssue {
    return selectedWith(assembly, choices, false);
}

export function selectWithFrameStorage(assembly: mut<Assembly>, choices: List<Choice>): Selection | SelectionIssue {
    return selectedWith(assembly, choices, true);
}
