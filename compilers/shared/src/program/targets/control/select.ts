import { PairIndex } from "../../../base/identity/pair-index.js";
import type { BodyStamps } from "../../../core/bodies/structure.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import { type Assembly, type Program } from "../../rows/program.js";
import { type Choice, entriesOf, Facts, SelectionIssue } from "../selection/facts.js";
import { storage } from "../selection/storage.js";
import { Suppliers } from "../selection/suppliers.js";
import { TaskFields } from "../selection/task-fields.js";
import { ReadyTasks } from "../selection/ready.js";
import { Device, type Domain, Host, type SelectedBody } from "./bodies.js";
import { Observations } from "./observations.js";
import { publishBody } from "./publication.js";

export { ById, ByName, type Choice, SelectionIssue } from "../selection/facts.js";
export type { Entry } from "../../rows/boundary.js";
export type { Demand, Subject, Source } from "../../rows/demand.js";
export type { DeviceCapture, DeviceEnvironment, DeviceSupplier, SelectedKernels } from "../selection/demand.js";

function key(domain: Domain): uint32 {
    return is<Host>(domain) ? 0 : 1;
}

export class Selection {
    readonly facts: Facts;
    private readonly positions: PairIndex;
    private readonly rows: List<SelectedBody>;

    constructor(facts: owned<Facts>, bodies: owned<List<SelectedBody>>) {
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
        this.facts = move(facts);
        this.rows = move(bodies);
    }

    body(number: uint32, domain: Domain): borrow<SelectedBody, this> {
        const index = this.positions.lookup(number, key(domain));
        if (index === null) {
            throw new Error("Body was not selected in this domain");
        }
        return rowAt(this.rows, index);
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
    const backing = storage(program, facts);
    let rows = createList<SelectedBody>();
    for (let pass: uint32 = 0; pass < 2; pass += 1) {
        const domain: Domain = pass === 0 ? new Host() : new Device();
        const count = pass === 0 ? facts.bodies.count + facts.kernels.additionalHosts() : facts.kernels.devices.count();
        for (let i: uint32 = 0; i < count; i += 1) {
            if (pass === 0 && i < facts.bodies.count && !facts.index.body(i)) {
                continue;
            }
            const view = new Observations(program, facts, i, domain, stamps.next());
            const body = publishBody(view, ready, suppliers, fields, backing);
            if (is<SelectionIssue>(body)) {
                return body;
            }
            appendRow(rows, move(body));
        }
    }
    return new Selection(move(facts), move(rows));
}

export function select(assembly: mut<Assembly>, choices: List<Choice>): Selection | SelectionIssue {
    const entries = entriesOf(assembly.program, choices);
    if (is<SelectionIssue>(entries)) {
        return entries;
    }
    const facts = new Facts(assembly.program, move(entries));
    const issue = facts.issue;
    if (issue !== null) {
        return issue;
    }
    return publish(assembly.program, move(facts), assembly.stamps);
}
