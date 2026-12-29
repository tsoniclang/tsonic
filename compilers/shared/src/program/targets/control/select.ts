import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { type Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import type { BodyStamps } from "../../../core/bodies/structure.js";
import type { ClosureKey, InstanceKey } from "../../../core/storage/key.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import type { KernelInstance, Kernels } from "../../rows/kernels.js";
import { type Assembly, type Program, siteOf } from "../../rows/program.js";
import { type Choice, entriesOf, Facts, SelectionIssue } from "../selection/facts.js";
import { ReadyTasks } from "../selection/ready.js";
import { Device, type Domain, Host, type SelectedBody } from "./bodies.js";
import { Observations } from "./observations.js";
import { publishBody } from "./publication.js";

export { ById, ByName, type Choice, SelectionIssue } from "../selection/facts.js";
export type { Entry } from "../../rows/boundary.js";
export type { Demand, Subject, Source } from "../../rows/demand.js";
export type { SelectedKernels } from "../selection/demand.js";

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
            const id = row.id;
            const number = is<Id<InstanceKey>>(id) ? facts.bodies.instance(id) : facts.bodies.closure(id);
            if (number >= facts.bodies.count || positions.insert(number, key(row.domain), i) !== null) {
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

// Distinct launch environments may refer to the same closed supplier.
// Compare the functions they choose, since the plan positions are local.
function choicesAgree(kernels: Kernels, a: PairIndex, b: PairIndex, calls: boolean): boolean {
    if (a.count() !== b.count()) {
        return false;
    }
    for (let i: uint32 = 0; i < a.count(); i += 1) {
        const x = a.valueAt(i);
        const y = b.lookup(a.leftAt(i), a.rightAt(i));
        if (y === null) {
            return false;
        }
        if (x === y) {
            continue;
        }
        if (calls) {
            if (rowAt(kernels.devices, x).body !== rowAt(kernels.devices, y).body) {
                return false;
            }
        } else if (rowAt(kernels.functions, x).body !== rowAt(kernels.functions, y).body) {
            return false;
        }
    }
    return true;
}

function sameDevice(kernels: Kernels, a: KernelInstance, b: KernelInstance): boolean {
    return (
        choicesAgree(kernels, a.calls, b.calls, true) &&
        choicesAgree(kernels, a.functions, b.functions, false) &&
        choicesAgree(kernels, a.values, b.values, false)
    );
}

function devices(program: Program, facts: Facts): Uint32Vector | SelectionIssue {
    let chosen = zeros(facts.bodies.count);
    const kernels: borrow<Kernels> = program.kernels;
    for (let i: uint32 = 0; i < facts.kernels.devices.count(); i += 1) {
        const index = facts.kernels.devices.at(i).position;
        const device = rowAt(kernels.devices, index);
        const number = device.body;
        const previous = chosen.at(number);
        if (previous === 0) {
            chosen.replace(number, index + 1);
        } else if (!sameDevice(kernels, rowAt(kernels.devices, previous - 1), device)) {
            const origin =
                number < program.instances()
                    ? program.instance(new Id<InstanceKey>(number)).origin
                    : program.closure(new Id<ClosureKey>(number - program.instances())).origin;
            const site = siteOf(program, origin);
            const method = device.methodSite;
            return new SelectionIssue(
                null,
                "AmbiguousDeviceBody",
                method === null ? site : siteOf(program, method),
                site,
            );
        }
    }
    return move(chosen);
}

function publish(program: Program, facts: owned<Facts>, stamps: mut<BodyStamps>): Selection | SelectionIssue {
    const chosen = devices(program, facts);
    if (is<SelectionIssue>(chosen)) {
        return chosen;
    }
    const ready = new ReadyTasks(program, facts.bodies);
    let rows = createList<SelectedBody>();
    for (let i: uint32 = 0; i < facts.bodies.count; i += 1) {
        for (let pass: uint32 = 0; pass < 2; pass += 1) {
            if (pass === 0 ? !facts.index.body(i) : chosen.at(i) === 0) {
                continue;
            }
            const domain: Domain = pass === 0 ? new Host() : new Device();
            const view = new Observations(program, facts, i, domain, stamps.next());
            const body = publishBody(view, ready);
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
