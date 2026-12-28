import type { OperationRow } from "../../../src/core/operations/operation.js";
import type { Action } from "../../../src/core/bodies/release.js";
import { Providers } from "../../../src/program/targets/selection/providers.js";
import { ProviderIssue } from "../../../src/program/targets/selection/cycles.js";
import { selectWithProviders } from "../../../src/program/targets/selection/selection.js";
import { ElementUses } from "../../../src/core/bodies/element-uses.js";
import type { Verified } from "../../../src/core/bodies/verified.js";
import { Outline } from "../../../src/program/rows/outline.js";
import { LoanSources } from "../../../src/program/loans/sources.js";
import { zeros } from "../../../src/base/identity/uint32-vector.js";
import { startsTask, uses } from "../../../src/program/targets/callers.js";
import { EndRemaining, Lose, RemainingParts, reverseDeclaration, Whole } from "../../../src/core/bodies/release.js";
import { endType, endUses } from "../../../src/core/bodies/uses.js";
import { Facts, neverFails, useEnd } from "../../../src/core/bodies/verified.js";
import { Value } from "../../../src/core/bodies/ways.js";
import type { Place } from "../../../src/core/storage/place.js";
import { patternOrigin, roleWritten } from "../../../src/core/storage/origin.js";
import type { Slot } from "../../../src/core/storage/slot.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { ownedPassing, readPassing } from "../../../src/types/rows/type-rows.js";
import { Id } from "../../../src/base/identity/id.js";
import type { ExternalKey, InstanceKey } from "../../../src/core/storage/key.js";
import { type borrow, is, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, rowAt, rowCount } from "../../../src/platform/list.js";
import type { Entry } from "../../../src/program/rows/boundary.js";
import { ById, ByName, type Choice, select, SelectionIssue } from "../../../src/program/targets/selection/selection.js";
import type { ModuleKey } from "../../../src/source/project.js";
import { failingTicketProgram } from "./ending.tsonic.js";
import { ticketBody, ticketProgram } from "./ticket.tsonic.js";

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

export function supportRequests(): boolean {
    const program = ticketProgram();
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const a = new Id<ExternalKey>(0);
    const b = new Id<ExternalKey>(1);
    const c = new Id<ExternalKey>(2);
    let providers = new Providers();
    const skipped = providers.operation(1, new Id<OperationRow>(4), c);
    providers.provide(c, null);
    providers.provide(c, null);
    providers.provide(a, null);
    const first = providers.operation(0, new Id<OperationRow>(4), a);
    providers.action(0, new Id<Action>(0), a);
    providers.operation(0, new Id<OperationRow>(4), b);
    const missing = selectWithProviders(program, choices, providers);
    if (!is<ProviderIssue>(missing) || missing.reason !== "Missing") return false;
    const absent = rowAt(missing.uses, 0).contract;
    if (!is<Id<ExternalKey>>(absent) || !absent.same(b)) return false;
    providers.provide(b, null);
    const ticket = program.input(program.at(program.instance(program.entry(0).instance).signature.inputs, 0)).type;
    providers.storage(ticket, true, b);
    const chosen = selectWithProviders(program, choices, providers);
    if (is<ProviderIssue | SelectionIssue>(chosen)) return false;
    if (chosen.providers.get(skipped) !== null || chosen.providers.count() !== 4) return false;
    const found = chosen.providers.get(first);
    if (found === null || found.reason !== "Operation") return false;
    const selected = found.contract;
    if (!is<Id<ExternalKey>>(selected) || !selected.same(a)) return false;
    if (chosen.providers.at(2).reason !== "Action" || chosen.providers.at(3).reason !== "End") return false;
    providers.adapter(a, c);
    const bad = selectWithProviders(program, choices, providers);
    return is<ProviderIssue>(bad) && bad.reason === "Ambiguous";
}

export function supportCycles(): boolean {
    const program = ticketProgram();
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    let providers = new Providers();
    const a = new Id<ExternalKey>(0);
    const b = new Id<ExternalKey>(1);
    const helper = new Id<ExternalKey>(2);
    providers.provide(a, null);
    providers.provide(b, null);
    providers.provide(helper, null);
    providers.adapter(a, helper);
    providers.adapter(b, helper);
    const shared = selectWithProviders(program, choices, providers);
    if (is<SelectionIssue | ProviderIssue>(shared) || shared.providers.count() !== 2) return false;
    providers.adapter(helper, b);
    const cycle = selectWithProviders(program, choices, providers);
    if (!is<ProviderIssue>(cycle) || cycle.reason !== "Cycle" || rowCount(cycle.uses) !== 3) return false;
    const start = rowAt(cycle.uses, 0).contract;
    const middle = rowAt(cycle.uses, 1).contract;
    const closing = rowAt(cycle.uses, 2).contract;
    if (!is<Id<ExternalKey>>(start) || !is<Id<ExternalKey>>(middle) || !is<Id<ExternalKey>>(closing)) return false;
    if (!start.same(closing) || start.same(middle)) return false;
    let direct = new Providers();
    direct.provide(a, null);
    direct.adapter(a, a);
    const self = selectWithProviders(program, choices, direct);
    if (!is<ProviderIssue>(self) || self.reason !== "Cycle" || rowCount(self.uses) !== 2) return false;
    let mismatch = new Providers();
    mismatch.provide(b, new Id<InstanceKey>(0));
    mismatch.adapter(a, b);
    const wrong = selectWithProviders(program, choices, mismatch);
    return is<ProviderIssue>(wrong) && wrong.reason === "Incompatible";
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

// Isolate one action at a time. No release row or exported result can supply the answer.
export function implicitEnds(): boolean {
    const body = ticketBody();
    let facts = new Facts(neverFails);
    const source = new Id<Slot>(0);
    const ticket = body.slot(source).type;
    const lost = endType(body, facts, new Lose(new Value(source, ticket, ownedPassing)));
    if (lost === null || !lost.same(ticket)) return false;
    if (endType(body, facts, new Lose(new Value(source, ticket, readPassing))) !== null) return false;
    const parts = facts.parts.add(new RemainingParts(source, new Whole(), reverseDeclaration));
    const remaining = endType(body, facts, new EndRemaining(parts));
    if (remaining === null || !remaining.same(ticket)) return false;
    const uses = endUses(new Id<Place>(0));
    return rowCount(uses) === 1 && rowAt(uses, 0).action.same(useEnd);
}

export function patternSite(): boolean {
    const pattern = new Id<Node>(8);
    const value = new Id<Node>(13);
    const row = patternOrigin(pattern, value);
    const source = row.patternSource;
    return row.node.same(pattern) && row.role.same(roleWritten) && source !== null && source.same(value);
}

export function callDependencies(): boolean {
    const program = failingTicketProgram();
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = select(program, choices);
    if (is<SelectionIssue>(selected)) return false;
    const starts = startsTask(program, selected);
    if (!starts.body(0)) return false;
    const constants = zeros(program.values());
    let external = zeros(program.externals());
    const empty = uses(program, selected, constants, external);
    if (empty.body(0) || empty.body(1)) return false;
    external.replace(4, 1);
    const cleanup = uses(program, selected, constants, external);
    const ticket = program.input(program.at(program.instance(program.entry(0).instance).signature.inputs, 0)).type;
    if (!cleanup.body(1) || !cleanup.release(ticket) || !cleanup.body(0)) return false;
    external.replace(4, 0);
    external.replace(2, 1);
    const tick = uses(program, selected, constants, external);
    return tick.body(0);
}

export function selectedLoans(): boolean {
    const program = ticketProgram();
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = select(program, choices);
    if (is<SelectionIssue>(selected)) return false;
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    const elements = new ElementUses(code);
    if (elements.following(code, code.body.root, 0, false) !== null) return false;
    const local = new LoanSources(program, selected.contents, code);
    const outline = new Outline(code.body);
    const last = local.lastOperations(code, outline);
    const uses = local.lastUses(code, outline);
    if (last.at(0) !== 0 || uses.at(0) <= outline.size(0)) return false;
    if (last.at(3) !== 6 || last.at(4) !== 0) return false;
    const ticket = code.body.slot(new Id<Slot>(0)).type;
    const release = selected.loans.nodes.released(ticket);
    if (release === null || selected.loans.firstTo(release) === 0) return false;
    return local.of(new Id<Slot>(0)).count() === 0;
}

// The same program has failures in three different phases, each independent of the other two.
export function externalEffects(): boolean {
    const program = failingTicketProgram();
    const check = program.external(new Id<ExternalKey>(1)).rules.effects;
    const tick = program.external(new Id<ExternalKey>(2)).rules.effects;
    const end = program.external(new Id<ExternalKey>(4)).rules.effects;
    return check.mayFail && !check.executionMayFail && !check.closeMayFail
        && !tick.mayFail && tick.executionMayFail && !tick.closeMayFail
        && !end.mayFail && !end.executionMayFail && end.closeMayFail;
}
