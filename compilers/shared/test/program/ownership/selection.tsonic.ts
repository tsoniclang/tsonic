import { selectedFacts } from "../selected-facts.tsonic.js";
import { ElementUses } from "../../../src/core/bodies/element-uses.js";
import type { Verified } from "../../../src/core/bodies/verified.js";
import { Outline } from "../../../src/program/rows/outline.js";
import { LoanSources } from "../../../src/program/loans/sources.js";
import { zeros } from "../../../src/base/identity/uint32-vector.js";
import { startsTask, uses } from "../../../src/program/targets/callers.js";
import { EndRemaining, Lose, RemainingParts, reverseDeclaration, Whole } from "../../../src/core/bodies/release.js";
import { endType, endUses } from "../../../src/core/bodies/accesses.js";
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
import { ById, ByName, type Choice, SelectionIssue } from "../../../src/program/targets/selection/facts.js";
import type { ModuleKey } from "../../../src/source/project.js";
import { failingTicketProgram } from "./ending.tsonic.js";
import { ticketBody, ticketProgram } from "./ticket.tsonic.js";

function rejects(choice: Choice, reason: string): boolean {
    const program = ticketProgram();
    let choices = createList<Choice>();
    appendRow<Choice>(choices, choice);
    const result = selectedFacts(program, choices);
    if (!is<SelectionIssue>(result)) {
        return false;
    }
    const position = result.position;
    return result.reason === reason && position !== null && position === 0;
}

export function selectionIssues(): boolean {
    const program = ticketProgram();
    let choices = createList<Choice>();
    const none = selectedFacts(program, choices);
    if (!is<SelectionIssue>(none) || none.reason !== "NoLibraryEntry" || none.position !== null) {
        return false;
    }
    const root = new Id<ModuleKey>(0);
    appendRow<Choice>(choices, new ByName(root, "run"));
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    appendRow<Choice>(choices, new ByName(root, "other"));
    const duplicate = selectedFacts(program, choices);
    if (!is<SelectionIssue>(duplicate)) {
        return false;
    }
    const position = duplicate.position;
    if (position === null || position !== 1 || duplicate.reason !== "Repeated") {
        return false;
    }
    return (
        rejects(new ByName(root, "other"), "Missing") &&
        rejects(new ByName(new Id<ModuleKey>(1), "run"), "InvalidRoot") &&
        rejects(new ById(new Id<Entry>(1)), "InvalidId")
    );
}

export function chosenTicket(): boolean {
    const program = ticketProgram();
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const result = selectedFacts(program, choices);
    if (is<SelectionIssue>(result)) {
        return false;
    }
    if (rowCount(result.entries) !== 1 || rowAt(result.entries, 0).name !== "run") {
        return false;
    }
    const task = program.instance(program.entry(0).instance).signature.result;
    const ticket = program.input(program.at(program.instance(program.entry(0).instance).signature.inputs, 0)).type;
    const cursor = result.contents.first(task);
    if (cursor === 0 || result.contents.edge(cursor).owned || !result.contents.edge(cursor).signature) {
        return false;
    }
    if (result.contents.group(task) !== null || result.contents.containsLoan(ticket)) {
        return false;
    }
    const frame = result.driver.frame;
    if (frame === null || frame.position !== 1) {
        return false;
    }
    let registered = false;
    let called: uint32 = 0;
    let ends: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(result.demand); i += 1) {
        const row = rowAt(result.demand, i);
        const id = row.subject;
        if (row.reason === "End") {
            ends += 1;
        }
        if (!is<Id<ExternalKey>>(id)) {
            continue;
        }
        const at = row.operation;
        const body = row.body;
        if (id.position === 4) {
            if (
                registered ||
                row.reason !== "External" ||
                body === null ||
                body !== frame.position ||
                at === null ||
                at.position !== 0
            ) {
                return false;
            }
            registered = true;
            continue;
        }
        if (row.reason !== "External" || id.position !== called || body === null || body !== 0 || at === null) {
            return false;
        }
        let site: uint32 = 13;
        if (called === 0) {
            site = 4;
        } else if (called === 1) {
            site = 8;
        } else if (called === 2) {
            site = 10;
        }
        if (at.position !== site) {
            return false;
        }
        called += 1;
    }
    return registered && called === 4 && ends === 6 && result.kernels.launches.count() === 0;
}

export function selectedHook(): boolean {
    const program = failingTicketProgram();
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ByName(new Id<ModuleKey>(0), "run"));
    const result = selectedFacts(program, choices);
    if (is<SelectionIssue>(result)) {
        return false;
    }
    const ticket = program.input(program.at(program.instance(program.entry(0).instance).signature.inputs, 0)).type;
    if (!result.contents.visible(ticket) || !result.contents.throws(ticket) || !result.contents.hookThrows(ticket)) {
        return false;
    }
    let hooks: uint32 = 0;
    let ends: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(result.demand); i += 1) {
        const row = rowAt(result.demand, i);
        const id = row.subject;
        if (is<Id<InstanceKey>>(id) && id.position === 1 && row.reason === "Code") {
            hooks += 1;
        }
        if (is<Id<ExternalKey>>(id) && id.position === 4 && row.reason === "External") {
            ends += 1;
        }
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
    if (lost === null || !lost.same(ticket)) {
        return false;
    }
    if (endType(body, facts, new Lose(new Value(source, ticket, readPassing))) !== null) {
        return false;
    }
    const parts = facts.parts.add(new RemainingParts(source, new Whole(), reverseDeclaration));
    const remaining = endType(body, facts, new EndRemaining(parts));
    if (remaining === null || !remaining.same(ticket)) {
        return false;
    }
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
    const selected = selectedFacts(program, choices);
    if (is<SelectionIssue>(selected)) {
        return false;
    }
    const starts = startsTask(program, selected);
    if (!starts.body(0)) {
        return false;
    }
    const constants = zeros(program.values());
    let external = zeros(program.externals());
    const empty = uses(program, selected, constants, external);
    if (empty.body(0) || empty.body(1)) {
        return false;
    }
    external.replace(4, 1);
    const cleanup = uses(program, selected, constants, external);
    const ticket = program.input(program.at(program.instance(program.entry(0).instance).signature.inputs, 0)).type;
    if (!cleanup.body(1) || !cleanup.release(ticket) || !cleanup.body(0)) {
        return false;
    }
    external.replace(4, 0);
    external.replace(2, 1);
    const tick = uses(program, selected, constants, external);
    return tick.body(0);
}

export function selectedLoans(): boolean {
    const program = ticketProgram();
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = selectedFacts(program, choices);
    if (is<SelectionIssue>(selected)) {
        return false;
    }
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    const elements = new ElementUses(code);
    if (elements.following(code, code.body.root, 0, false) !== null) {
        return false;
    }
    const local = new LoanSources(program, selected.contents, code);
    const outline = new Outline(code.body);
    const last = local.lastOperations(code, outline);
    const uses = local.lastUses(code, outline);
    if (last.at(0) !== 0 || uses.at(0) <= outline.size(0)) {
        return false;
    }
    if (last.at(3) !== 6 || last.at(4) !== 0) {
        return false;
    }
    const ticket = code.body.slot(new Id<Slot>(0)).type;
    const release = selected.loans.nodes.released(ticket);
    if (release === null || selected.loans.firstTo(release) === 0) {
        return false;
    }
    return local.of(new Id<Slot>(0)).count() === 0;
}

// The same program has failures in three different phases, each independent of the other two.
export function externalEffects(): boolean {
    const program = failingTicketProgram();
    const check = program.external(new Id<ExternalKey>(1)).rules.effects;
    const tick = program.external(new Id<ExternalKey>(2)).rules.effects;
    const end = program.external(new Id<ExternalKey>(4)).rules.effects;
    return (
        check.mayFail &&
        !check.executionMayFail &&
        !check.closeMayFail &&
        !tick.mayFail &&
        tick.executionMayFail &&
        !tick.closeMayFail &&
        !end.mayFail &&
        !end.executionMayFail &&
        end.closeMayFail
    );
}
