import { Id } from "../../../src/base/identity/id.js";
import type { ExternalKey, InstanceKey } from "../../../src/core/storage/key.js";
import { is, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, rowAt, rowCount } from "../../../src/platform/list.js";
import type { Entry } from "../../../src/program/rows/boundary.js";
import { ById, ByName, type Choice, select, SelectionIssue } from "../../../src/program/targets/selection/selection.js";
import type { ModuleKey } from "../../../src/source/project.js";
import { failingTicketProgram } from "./ending.tsonic.js";
import { ticketProgram } from "./ticket.tsonic.js";

function rejects(choice: Choice, reason: string): boolean {
    const program = ticketProgram();
    let choices = createList<Choice>();
    appendRow<Choice>(choices, choice);
    const result = select(program, choices);
    if (!is<SelectionIssue>(result)) return false;
    const position = result.position;
    return result.reason === reason && position !== null && position === 0;
}

export function selectionIssues(): boolean {
    const program = ticketProgram();
    let choices = createList<Choice>();
    const none = select(program, choices);
    if (!is<SelectionIssue>(none) || none.reason !== "NoLibraryEntry" || none.position !== null) return false;
    const root = new Id<ModuleKey>(0);
    appendRow<Choice>(choices, new ByName(root, "run"));
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    appendRow<Choice>(choices, new ByName(root, "other"));
    const duplicate = select(program, choices);
    if (!is<SelectionIssue>(duplicate)) return false;
    const position = duplicate.position;
    if (position === null || position !== 1 || duplicate.reason !== "Repeated") return false;
    return rejects(new ByName(root, "other"), "Missing")
        && rejects(new ByName(new Id<ModuleKey>(1), "run"), "InvalidRoot")
        && rejects(new ById(new Id<Entry>(1)), "InvalidId");
}

export function chosenTicket(): boolean {
    const program = ticketProgram();
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const result = select(program, choices);
    if (is<SelectionIssue>(result)) return false;
    if (rowCount(result.entries) !== 1 || rowAt(result.entries, 0).name !== "run") return false;
    const task = program.instance(program.entry(0).instance).signature.result;
    const ticket = program.input(program.at(program.instance(program.entry(0).instance).signature.inputs, 0)).type;
    const cursor = result.contents.first(task);
    if (cursor === 0 || result.contents.edge(cursor).owned || !result.contents.edge(cursor).signature) return false;
    if (result.contents.group(task) !== null || result.contents.containsLoan(ticket)) return false;
    let called: uint32 = 0;
    let ends: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(result.demand); i += 1) {
        const row = rowAt(result.demand, i);
        const id = row.subject;
        if (row.reason === "End") ends += 1;
        if (!is<Id<ExternalKey>>(id)) continue;
        const at = row.operation;
        const body = row.body;
        if (row.reason !== "External" || id.position !== called || body === null || body !== 0 || at === null) return false;
        let site: uint32 = 13;
        if (called === 0) site = 4;
        else if (called === 1) site = 8;
        else if (called === 2) site = 10;
        if (at.position !== site) return false;
        called += 1;
    }
    return called === 4 && ends === 2 && result.kernels.launches.count() === 0;
}

export function selectedHook(): boolean {
    const program = failingTicketProgram();
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ByName(new Id<ModuleKey>(0), "run"));
    const result = select(program, choices);
    if (is<SelectionIssue>(result)) return false;
    const ticket = program.input(program.at(program.instance(program.entry(0).instance).signature.inputs, 0)).type;
    if (!result.contents.visible(ticket) || !result.contents.throws(ticket) || !result.contents.hookThrows(ticket)) return false;
    let hooks: uint32 = 0;
    let ends: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(result.demand); i += 1) {
        const row = rowAt(result.demand, i);
        const id = row.subject;
        if (is<Id<InstanceKey>>(id) && id.position === 1 && row.reason === "Code") hooks += 1;
        if (is<Id<ExternalKey>>(id) && id.position === 4 && row.reason === "External") ends += 1;
    }
    return hooks === 1 && ends === 1;
}
