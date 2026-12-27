import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { zeros } from "../../../src/base/identity/uint32-vector.js";
import { Application } from "../../../src/core/bodies/function.js";
import type { Action } from "../../../src/core/bodies/release.js";
import { Verified } from "../../../src/core/bodies/verified.js";
import type { ExternalKey } from "../../../src/core/storage/key.js";
import { ClassForm, ClassLayout, Field } from "../../../src/core/storage/layout.js";
import { Origin, roleWritten } from "../../../src/core/storage/origin.js";
import { Definition } from "../../../src/core/storage/signature.js";
import type { Declaration } from "../../../src/names/declarations/declaration.js";
import { Error, is, move, type owned } from "../../../src/platform/core.js";
import { appendRow, createList } from "../../../src/platform/list.js";
import { type Entry, External, Overload } from "../../../src/program/rows/boundary.js";
import type { Program } from "../../../src/program/rows/program.js";
import { project, type Retained } from "../../../src/program/targets/control/releases.js";
import { Releasing } from "../../../src/program/targets/releasing.js";
import { ById, type Choice, select, type Selection, SelectionIssue } from "../../../src/program/targets/selection/selection.js";
import { SharedOwners } from "../../../src/program/targets/shared-owners.js";
import { ExternalRules, InputRules, type ParameterRule, type PlaceRule } from "../../../src/source/external.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { kindInt32, kindList, kindNominal, kindShared } from "../../../src/types/domains/domains.js";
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
    if (!end.has(ticket) || end.group(ticket) !== null) return "missing";
    if (end.throws(ticket) !== end.hookThrows(ticket)) return "wrong hook effect";
    return end.throws(ticket) ? "throws" : "active";
}

export function ticketEnd(fails: boolean): string {
    if (fails) return ending(failingTicketProgram());
    return ending(ticketProgram());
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
    const form = new ClassForm(false, null, false, null, null);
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
        rows.externals.append(new External(definition, new Overload(null, 0), app, record.signature, move(rules)));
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
    const owners = new SharedOwners(program, selected);
    if (owners.reached(shared) !== owners.reached(list) || owners.cross(node) !== owners.reached(shared)) {
        throw new Error("Exposure did not follow the payload");
    }
    return owners.cross(node);
}

export function recursiveStorage(): boolean { return graph(false, true); }
export function crosses(expose: boolean): boolean { return graph(expose, false); }
