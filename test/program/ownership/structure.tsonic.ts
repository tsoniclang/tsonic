import type { Outside } from "../../../src/program/types/outside.js";
import { Run } from "../../../src/core/storage/run.js";
import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { zeros } from "../../../src/base/identity/uint32-vector.js";
import { Application } from "../../../src/core/bodies/function.js";
import type { Action } from "../../../src/core/bodies/release.js";
import { Verified } from "../../../src/core/bodies/verified.js";
import type { ExternalKey } from "../../../src/core/storage/key.js";
import { Cleanup, type CleanupPart, ClassForm, ClassLayout, Field } from "../../../src/core/storage/layout.js";
import { Origin, roleWritten } from "../../../src/core/storage/origin.js";
import { CallSignature, Definition } from "../../../src/core/storage/signature.js";
import type { Declaration } from "../../../src/names/declarations/declaration.js";
import { type borrow, Error, is, move, type owned } from "../../../src/platform/core.js";
import { appendRow, createList } from "../../../src/platform/list.js";
import { Loans } from "../../../src/program/loans/positions.js";
import { type Entry, External, Overload } from "../../../src/program/rows/boundary.js";
import type { Program } from "../../../src/program/rows/program.js";
import { project, type Retained } from "../../../src/program/targets/control/releases.js";
import { Releasing } from "../../../src/program/targets/releasing.js";
import { ById, type Choice, select, type Selection, SelectionIssue } from "../../../src/program/targets/selection/selection.js";
import { ExternalRules, InputRules, type ParameterRule, type PlaceRule } from "../../../src/source/external.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { kindWeak, kindAtomic, kindMutex, kindInt32, kindList, kindNominal, kindShared } from "../../../src/types/domains/domains.js";
import { Types } from "../../../src/types/formation/formation.js";
import { ownedPassing, type TypeRow } from "../../../src/types/rows/type-rows.js";
import { failingTicketProgram } from "./ending.tsonic.js";
import { addRun, ticketBody, ticketFacts, ticketProgram, ticketRows, ticketSites, TicketTypes } from "./ticket.tsonic.js";

function choose(program: Program): Selection {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const result = select(program, choices);
    if (is<SelectionIssue>(result)) throw new Error(result.reason);
    return move(result);
}

function ending(program: owned<Program>): string {
    const selected = choose(program);
    const code = selected.bodies.code(program, 0);
    const ticket = code.body.slot(code.body.at(code.body.inputs, 0)).type;
    const end = new Releasing(program, selected, zeros(program.types.count()));
    if (end.group(ticket) !== null) return "unexpected group";
    if (!end.has(ticket)) return "inactive";
    if (end.throws(ticket) !== end.hookThrows(ticket)) return "wrong hook effect";
    return end.throws(ticket) ? "throws" : "active";
}

export function ticketEnd(fails: boolean): string {
    if (fails) return ending(failingTicketProgram());
    return ending(ticketProgram());
}

export function nativeEnds(): boolean {
    let types = new Types();
    const t = new TicketTypes(types);
    let rows = ticketRows(types, t, null);
    let number = new IdList<TypeRow>();
    number.append(types.primitive(kindInt32));
    const atomic = types.library(kindAtomic, number);
    const plain = types.library(kindMutex, number);
    let owner = new IdList<TypeRow>();
    owner.append(t.ticket);
    const weak = types.library(kindWeak, owner);
    const mutex = types.library(kindMutex, owner);
    let item = new IdList<TypeRow>();
    item.append(weak);
    const list = types.library(kindList, item);
    const parts = new Run<CleanupPart>(0, 0);
    rows.addCleanup(new Cleanup(weak, null, parts));
    rows.addCleanup(new Cleanup(atomic, null, parts));
    rows.addCleanup(new Cleanup(plain, null, parts));
    rows.addCleanup(new Cleanup(list, null, parts));
    rows.addCleanup(new Cleanup(mutex, null, parts));
    addRun(types, t, rows, new Verified(ticketBody(), ticketFacts()));
    const program = ticketSites(move(types), move(rows));
    const selected = choose(program);
    let own = zeros(program.types.count());
    const empty = new Releasing(program, selected, own);
    if (empty.has(weak) || empty.has(atomic) || empty.has(plain) || empty.has(mutex) || empty.has(list)) return false;
    own.replace(t.ticket.position, 1);
    const native = new Releasing(program, selected, own);
    if (!native.has(t.ticket) || !native.has(mutex) || native.has(weak) || native.has(list)) return false;
    own.replace(weak.position, 1);
    const stored = new Releasing(program, selected, own);
    return stored.has(weak) && stored.has(list) && !stored.has(plain) && !stored.has(atomic);
}

export function taskClose(): boolean {
    const program = ticketProgram();
    const selected = choose(program);
    const task = program.external(new Id<ExternalKey>(2)).signature.result;
    const end = new Releasing(program, selected, zeros(program.types.count()));
    const p = project(program, selected.bodies, 0, createList<Retained>());
    const close = new Id<Action>(0);
    return end.throws(task) && !end.hookThrows(task) && p.work(close) && !p.fails(close);
}

// Internal structure controls. Add Node { children: Node[] } to the type table.
// Only the positive control passes Shared<Node> as an actual to record.
function graph(expose: boolean, storage: boolean): boolean {
    let types = new Types();
    const t = new TicketTypes(types);
    let rows = ticketRows(types, t, null);
    const node = types.nominal(new Id<Declaration>(1), new IdList<TypeRow>(), kindNominal);
    let args = new IdList<TypeRow>();
    args.append(node);
    const list = types.library(kindList, args);
    const shared = types.library(kindShared, args);
    // This list was interned during checking. It has no storage in the program.
    let extra = new IdList<TypeRow>();
    extra.append(types.primitive(kindInt32));
    const spare = types.library(kindList, extra);
    const source = new Origin(new Id<Node>(1), roleWritten);
    rows.addName(new Id<Declaration>(1), "Node", source);
    const children = rows.fields.add(new Field(null, "children", list, ownedPassing));
    const form = new ClassForm(false, null, false, null);
    const fields = rows.pool.single(children);
    rows.addClass(new ClassLayout(source, node, "Node", form, fields));
    rows.addEvidence(node, false, false);
    rows.addEvidence(shared, false, false);
    rows.addEvidence(list, false, false);
    if (expose) {
        const record = rows.externals.pop();
        const definition = new Definition(record.origin, record.module, record.name);
        const inputs = new InputRules(createList<ParameterRule>(), createList<PlaceRule>());
        const rules = new ExternalRules("record", true, record.rules.effects, null, move(inputs));
        const app = new Application(null, rows.pool.single(shared));
        // Exposure follows the signature. A generic argument alone sends no value across the boundary.
        const result = new CallSignature(record.signature.inputs, false, shared, ownedPassing, record.signature.origins);
        rows.externals.append(new External(definition, new Overload(null, 0, null), app, result, move(rules)));
    }
    addRun(types, t, rows, new Verified(ticketBody(), ticketFacts()));
    const program = ticketSites(move(types), move(rows));
    const selected = choose(program);
    if (storage) {
        let needs = zeros(program.types.count());
        needs.replace(list.position, 1);
        const end = new Releasing(program, selected, needs);
        const group = end.group(node);
        const listGroup = end.group(list);
        return !end.has(spare) && group !== null && listGroup !== null && listGroup === group && end.has(node) && needs.at(node.position) === 0;
    }
    const owners: borrow<Outside> = selected.outside;
    if (owners.crosses(shared) !== owners.crosses(list) || owners.crosses(node) !== owners.crosses(shared)) {
        throw new Error("Exposure did not follow the payload");
    }
    return owners.crosses(node);
}

export function recursiveStorage(): boolean { return graph(false, true); }
export function crosses(expose: boolean): boolean { return graph(expose, false); }

export function uncomputedLoans(readPositions: boolean): boolean {
    const loans = new Loans();
    const type = new Id<TypeRow>(0);
    return readPositions ? loans.at(type).count() === 0 : loans.count(type) === 0;
}
