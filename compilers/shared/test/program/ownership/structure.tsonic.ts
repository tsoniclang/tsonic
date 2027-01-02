import { selectedFacts } from "../selected-facts.tsonic.js";
import { BodyStamps } from "../../../src/core/bodies/structure.js";
import type { Outside } from "../../../src/program/types/outside.js";
import { Run, type ProgramPool } from "../../../src/core/storage/run.js";
import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { zeros } from "../../../src/base/identity/uint32-vector.js";
import type { Action } from "../../../src/core/bodies/release.js";

import type { ExternalKey } from "../../../src/core/storage/key.js";
import { Cleanup, type CleanupPart, ClassForm, ClassLayout, Field } from "../../../src/core/storage/layout.js";
import { Origin, roleWritten } from "../../../src/core/storage/origin.js";
import type { Declaration } from "../../../src/names/declarations/declaration.js";
import { type borrow, Error, is, move, type owned } from "../../../src/platform/core.js";
import { appendRow, createList } from "../../../src/platform/list.js";
import { Loans } from "../../../src/program/loans/positions.js";
import { type Entry } from "../../../src/program/rows/boundary.js";
import type { Program } from "../../../src/program/rows/program.js";
import { Actions, ActionScope, type Retained } from "../../../src/program/targets/control/exits.js";
import { Releasing } from "../../../src/program/targets/releasing.js";
import { ById, type Choice, type Facts, SelectionIssue } from "../../../src/program/targets/selection/facts.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { kindInt32, kindList, kindNominal } from "../../../src/types/domains/domains.js";
import { declaredStep } from "../../../src/types/domains/steps.js";
import { Types } from "../../../src/types/formation/formation.js";
import { ownedPassing, type TypeRow } from "../../../src/types/rows/type-rows.js";
import { failingTicketProgram } from "./ending.tsonic.js";
import {
    addRun,
    ticketCode,
    ticketProgram,
    ticketImports,
    ticketRows,
    ticketSites,
    TicketTypes,
} from "./ticket.tsonic.js";

function choose(program: Program): Facts {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const result = selectedFacts(program, choices);
    if (is<SelectionIssue>(result)) {
        throw new Error(result.reason);
    }
    return move(result);
}

function ending(program: owned<Program>): string {
    const selected = choose(program);
    const code = selected.bodies.code(program, 0);
    const ticket = code.body.slot(code.body.at(code.body.inputs, 0)).type;
    const end = new Releasing(program, selected, zeros(program.types.count()));
    if (end.group(ticket) !== null) {
        return "unexpected group";
    }
    if (!end.has(ticket)) {
        return "inactive";
    }
    if (end.throws(ticket) !== end.hookThrows(ticket)) {
        return "wrong hook effect";
    }
    return end.throws(ticket) ? "throws" : "active";
}

export function ticketEnd(fails: boolean): string {
    if (fails) {
        return ending(failingTicketProgram());
    }
    return ending(ticketProgram());
}

export function nativeEnds(): boolean {
    let types = new Types();
    const t = new TicketTypes(types);
    let rows = ticketRows(types, t, null);
    let number = new IdList<TypeRow>();
    number.append(types.primitive(kindInt32));
    const plain = types.library(kindList, number);
    let owner = new IdList<TypeRow>();
    owner.append(t.ticket);
    const tickets = types.library(kindList, owner);
    let item = new IdList<TypeRow>();
    item.append(plain);
    const list = types.library(kindList, item);
    const parts = new Run<CleanupPart, ProgramPool>(0, 0);
    rows.addCleanup(new Cleanup(plain, null, parts));
    rows.addCleanup(new Cleanup(list, null, parts));
    rows.addCleanup(new Cleanup(tickets, null, parts));
    let stamps = new BodyStamps();
    addRun(types, t, rows, ticketCode(stamps, t));
    const program = ticketSites(stamps, move(types), move(rows));
    const selected = choose(program);
    let own = zeros(program.types.count());
    const empty = new Releasing(program, selected, own);
    if (empty.has(plain) || empty.has(tickets) || empty.has(list)) {
        return false;
    }
    own.replace(t.ticket.position, 1);
    const native = new Releasing(program, selected, own);
    if (!native.has(t.ticket) || !native.has(tickets) || native.has(plain) || native.has(list)) {
        return false;
    }
    own.replace(plain.position, 1);
    const stored = new Releasing(program, selected, own);
    return stored.has(plain) && stored.has(list) && stored.has(tickets);
}

export function taskClose(): boolean {
    const program = ticketProgram();
    const selected = choose(program);
    const task = program.external(new Id<ExternalKey>(2)).signature.result;
    const end = new Releasing(program, selected, zeros(program.types.count()));
    const code = selected.bodies.code(program, 0);
    const conservative = new Actions(program, code, createList<Retained>(), null);
    const active = new Actions(program, code, createList<Retained>(), new ActionScope(selected, 0, null));
    const close = new Id<Action>(0);
    return (
        end.throws(task) &&
        !end.hookThrows(task) &&
        conservative.work(close) &&
        !conservative.fails(close) &&
        active.work(close) &&
        !active.fails(close)
    );
}

// Internal structure controls. Add Node { children: Node[] } to the type table.
// Only the positive control has a Node[][] field in the entry input.
function graph(expose: boolean, storage: boolean): boolean {
    let types = new Types();
    const t = new TicketTypes(types);
    let rows = ticketImports(types, t);
    const node = types.nominal(new Id<Declaration>(1), new IdList<TypeRow>(), kindNominal);
    let args = new IdList<TypeRow>();
    args.append(node);
    const list = types.library(kindList, args);
    let nested = new IdList<TypeRow>();
    nested.append(list);
    const matrix = types.library(kindList, nested);
    // This list was interned during checking. It has no storage in the program.
    let extra = new IdList<TypeRow>();
    extra.append(types.primitive(kindInt32));
    const spare = types.library(kindList, extra);
    const source = new Origin(new Id<Node>(1), roleWritten);
    rows.addName(new Id<Declaration>(1), "Node", source);
    const children = rows.fields.add(
        new Field(null, declaredStep(new Id<Declaration>(2)), "children", list, ownedPassing),
    );
    const form = new ClassForm(false, null, false, null);
    const fields = rows.pool.single(children);
    rows.addClass(new ClassLayout(source, node, "Node", form, fields));
    rows.addEvidence(node, false, false);
    rows.addEvidence(matrix, false, false);
    rows.addEvidence(list, false, false);
    rows.addName(new Id<Declaration>(0), "Ticket", source);
    const parts = expose
        ? rows.pool.single(
              rows.fields.add(new Field(null, declaredStep(new Id<Declaration>(3)), "values", matrix, ownedPassing)),
          )
        : new Run<Field, ProgramPool>(0, 0);
    rows.addClass(new ClassLayout(source, t.ticket, "Ticket", form, parts));
    rows.addEvidence(t.ticket, false, false);
    rows.addCleanup(new Cleanup(t.ticket, null, new Run<CleanupPart, ProgramPool>(0, 0)));
    let stamps = new BodyStamps();
    addRun(types, t, rows, ticketCode(stamps, t));
    const program = ticketSites(stamps, move(types), move(rows));
    const selected = choose(program);
    if (storage) {
        let needs = zeros(program.types.count());
        needs.replace(list.position, 1);
        const end = new Releasing(program, selected, needs);
        const group = end.group(node);
        const listGroup = end.group(list);
        return (
            !end.has(spare) &&
            group !== null &&
            listGroup !== null &&
            listGroup === group &&
            end.has(node) &&
            needs.at(node.position) === 0
        );
    }
    const owners: borrow<Outside> = selected.outside;
    if (owners.crosses(matrix) !== owners.crosses(list) || owners.crosses(node) !== owners.crosses(matrix)) {
        throw new Error("Exposure did not follow the payload");
    }
    return owners.crosses(node);
}

export function recursiveStorage(): boolean {
    return graph(false, true);
}
export function crosses(expose: boolean): boolean {
    return graph(expose, false);
}

export function uncomputedLoans(readPositions: boolean): boolean {
    const loans = new Loans();
    const type = new Id<TypeRow>(0);
    return readPositions ? loans.at(type).count() === 0 : loans.count(type) === 0;
}
