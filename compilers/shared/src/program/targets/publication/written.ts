import { PairIndex } from "../../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import type { TemplateTypes } from "../../../core/bodies/body.js";
import { Id } from "../../../base/identity/id.js";
import { InstanceKey, type InstanceId } from "../../../core/storage/key.js";
import type { ExpressionRef } from "../../../core/bodies/structure.js";
import { Call, type ExpressionKind } from "../../../core/bodies/expressions.js";
import type { Suspension, Use } from "../control/events.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../../platform/list.js";
import type { Program } from "../../rows/program.js";
import { Host, type Invocation, type SelectedBody, type Target } from "../control/bodies.js";
import { SelectionIssue } from "../selection/facts.js";
import { ReadyTasks } from "../selection/ready.js";
import { Suppliers } from "../selection/suppliers.js";
import { TaskFields } from "../selection/task-fields.js";
import { Observations, WrittenStamp } from "./observations.js";
import { publishBody } from "./publish.js";
import type { Selection } from "./select.js";

// Only sites whose members select distinct written callees need a table.
// Intern (site, application) once, preserving order of first encounter.
class Alternatives {
    private sites: PairIndex;
    private targets: List<Uint32Vector>;

    constructor() {
        this.sites = new PairIndex();
        this.targets = createList<Uint32Vector>();
    }

    private record(
        this: mut<Alternatives>,
        seen: mut<PairIndex>,
        group: uint32,
        position: uint32,
        target: uint32,
    ): void {
        const next = rowCount(this.targets);
        const prior = this.sites.insert(group, position, next);
        if (prior === null) {
            appendRow(this.targets, new Uint32Vector(0xffff_ffff));
        }
        const site = prior ?? next;
        if (seen.insert(site, target, 1) === null) {
            let values = editRow(this.targets, site);
            values.append(target);
        }
    }

    collect(
        this: mut<Alternatives>,
        program: Program,
        selected: Selection,
        groups: Uint32Vector,
        counts: Uint32Vector,
    ): void {
        let seen = new PairIndex();
        for (let i: uint32 = 0; i < groups.count(); i += 1) {
            const group = groups.at(i);
            if (counts.at(group) < 2) {
                continue;
            }
            const open: borrow<TemplateTypes | null> = program.instance(new Id<InstanceKey>(i)).code.body.rows.template;
            if (open === null) {
                throw new Error("Missing template for a written group");
            }
            const body = selected.body(i, new Host());
            for (let j: uint32 = 0; j < rowCount(open.calls); j += 1) {
                if (!is<InstanceKey>(rowAt(open.calls, j))) {
                    continue;
                }
                const expression = body.expression(body.expressionRef(j));
                const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = expression.kind;
                if (expression.reachable && is<Call<Use, Invocation>>(call)) {
                    const target: borrow<Target> = call.target.target;
                    if (is<Id<InstanceKey>>(target)) {
                        this.record(seen, group, j, target.position);
                    }
                }
            }
        }
        // Drop the sites with only one written callee, including a single
        // generic routine used at any number of different actual types.
        let sites = new PairIndex();
        let targets = createList<Uint32Vector>();
        for (let i: uint32 = 0; i < this.sites.count(); i += 1) {
            const values = rowAt(this.targets, i);
            const first = groups.at(values.at(0));
            for (let j: uint32 = 1; j < values.count(); j += 1) {
                if (groups.at(values.at(j)) !== first) {
                    sites.insert(this.sites.leftAt(i), this.sites.rightAt(i), rowCount(targets));
                    let kept = new Uint32Vector(values.count());
                    for (let k: uint32 = 0; k < values.count(); k += 1) {
                        kept.append(values.at(k));
                    }
                    appendRow(targets, move(kept));
                    break;
                }
            }
        }
        this.sites = move(sites);
        this.targets = move(targets);
    }

    at(group: uint32, position: uint32): List<InstanceId> {
        let result = createList<InstanceId>();
        const site = this.sites.lookup(group, position);
        if (site !== null) {
            const values = rowAt(this.targets, site);
            for (let i: uint32 = 0; i < values.count(); i += 1) {
                appendRow(result, new Id<InstanceKey>(values.at(i)));
            }
        }
        return move(result);
    }
}

// A definition with formals is written with them, also for a single application.
function formals(program: Program, position: uint32): boolean {
    const row = program.instance(new Id<InstanceKey>(position));
    const owner = row.application.owner;
    return (
        row.code.body.rows.template !== null &&
        (row.application.actuals.count !== 0 || (owner !== null && program.types.argumentCount(owner) !== 0))
    );
}

export class Written {
    private readonly positions: PairIndex;
    private readonly rows: List<SelectedBody>;
    private readonly ranges: PairIndex;
    private readonly alternatives: Alternatives;

    constructor(program: Program, selected: Selection, groups: Uint32Vector) {
        let ranges = new PairIndex();
        let counts = zeros(groups.count());
        let failures = zeros(groups.count());
        let shared = new Uint32Vector(groups.count());
        for (let i: uint32 = 0; i < groups.count(); i += 1) {
            const group = groups.at(i);
            if (selected.facts.index.body(i) && selected.facts.failures.body(i)) {
                failures.replace(group, 1);
            }
            if (i === group && selected.facts.index.body(i)) {
                const body = selected.body(i, new Host());
                ranges.insert(i, body.owner.serial, body.expressionCount());
            }
            const count = counts.at(group);
            counts.replace(group, count + 1);
        }
        for (let i: uint32 = 0; i < groups.count(); i += 1) {
            if (counts.at(i) > 1 || (i === groups.at(i) && selected.facts.index.body(i) && formals(program, i))) {
                shared.append(i);
            }
        }
        let positions = new PairIndex();
        let rows = createList<SelectedBody>();
        if (shared.count() !== 0) {
            const ready = new ReadyTasks(program, selected.facts.bodies);
            const suppliers = new Suppliers(program, selected.facts);
            const fields = new TaskFields(program, selected.facts);
            for (let i: uint32 = 0; i < shared.count(); i += 1) {
                const group = shared.at(i);
                const original = selected.body(group, new Host());
                const view = new Observations(
                    program,
                    selected.facts,
                    group,
                    new Host(),
                    new WrittenStamp(original.owner, true, failures.at(group) !== 0),
                );
                const body = publishBody(view, ready, suppliers, fields, selected.facts.storage);
                if (is<SelectionIssue>(body)) {
                    throw new Error(body.reason);
                }
                positions.insert(group, 0, rowCount(rows));
                appendRow(rows, move(body));
                if (view.code.body.rows.joinedFailures() || original.signature.fails !== view.fails) {
                    const storage = new Observations(
                        program,
                        selected.facts,
                        group,
                        new Host(),
                        new WrittenStamp(original.owner, false, view.fails),
                    );
                    const physical = publishBody(storage, ready, suppliers, fields, selected.facts.storage);
                    if (is<SelectionIssue>(physical)) {
                        throw new Error(physical.reason);
                    }
                    positions.insert(group, 1, rowCount(rows));
                    appendRow(rows, move(physical));
                }
            }
        }
        let alternatives = new Alternatives();
        if (shared.count() !== 0) {
            alternatives.collect(program, selected, groups, counts);
        }
        this.alternatives = move(alternatives);
        this.ranges = move(ranges);
        this.positions = move(positions);
        this.rows = move(rows);
    }

    choices(group: uint32, ref: ExpressionRef): List<InstanceId> {
        const count = this.ranges.lookup(group, ref.owner.serial);
        if (count === null || ref.position >= count) {
            throw new Error("Expression does not belong to the written body");
        }
        return this.alternatives.at(group, ref.position);
    }

    implementation(selected: Selection, group: uint32): borrow<SelectedBody, this | selected> {
        const position = this.positions.lookup(group, 1);
        return position === null ? selected.body(group, new Host()) : rowAt(this.rows, position);
    }

    body(selected: Selection, group: uint32): borrow<SelectedBody, this | selected> {
        const position = this.positions.lookup(group, 0);
        return position === null ? selected.body(group, new Host()) : rowAt(this.rows, position);
    }
}
