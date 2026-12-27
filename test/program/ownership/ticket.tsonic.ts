import { Id } from "../../../src/base/identity/id.js";
import { resultOf, returnedTo } from "../../../src/core/bodies/inputs.js";
import { Body, BodyRows } from "../../../src/core/bodies/body.js";
import { Loop, Scope } from "../../../src/core/operations/control.js";
import { OperationRow } from "../../../src/core/operations/operation.js";
import { blockOccurrences, suspends } from "../../../src/core/bodies/walk.js";
import { below, through } from "../../../src/core/operations/compute.js";
import { Advance, Element, Entry, Produce, Scalar } from "../../../src/core/operations/control.js";
import { Block } from "../../../src/core/storage/block.js";
import type { Slot } from "../../../src/core/storage/slot.js";
import { Action, always, type FlagChange, Release, RunEnd } from "../../../src/core/bodies/release.js";
import { Facts, releaseFailureOnly, Verified } from "../../../src/core/bodies/verified.js";
import { Caller, CallerError, FailedEnd, Possible, Raising, Returning, Route, Start, Void } from "../../../src/core/bodies/ways.js";
import { LoopMark, rootScope, ScopeMark } from "../../../src/core/storage/marks.js";
import type { Place } from "../../../src/core/storage/place.js";
import { Run } from "../../../src/core/storage/run.js";
import type { TypeRow } from "../../../src/types/rows/type-rows.js";
import { IdList } from "../../../src/base/identity/list.js";
import { Table } from "../../../src/base/identity/table.js";
import { constructorForm, ordinaryForm, taskForm } from "../../../src/core/bodies/function.js";
import { Cleanup, type CleanupPart, NoEnd, Storage } from "../../../src/core/storage/layout.js";
import { Origin, roleWritten } from "../../../src/core/storage/origin.js";
import { appendRow, createList } from "../../../src/platform/list.js";
import { ExportedAlias, Module, Site } from "../../../src/program/rows/boundary.js";
import { Outline } from "../../../src/program/rows/outline.js";
import { Program, ProgramRows } from "../../../src/program/rows/program.js";
import { Lines } from "../../../src/source/position.js";
import type { ModuleKey } from "../../../src/source/project.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { kindList, kindString, kindTask, kindVoid } from "../../../src/types/domains/domains.js";
import { Types } from "../../../src/types/formation/formation.js";
import { is, move, type uint32 } from "../../../src/platform/core.js";

function request(step: Advance, waits: boolean, restores: boolean): boolean {
    const output = resultOf(step);
    if (output === null || output.position !== 4 || suspends(step) !== waits) return false;
    const source = returnedTo(step);
    if (source === null) return !restores;
    return restores && source.position === 2;
}

export function traversalForms(): boolean {
    const source = new Id<Slot>(2);
    const item = new Id<Slot>(4);
    const end = new Block(8, 1);
    return request(new Advance(source, new Element(item), end), false, false)
        && request(new Advance(source, new Entry(item), end), false, false)
        && request(new Advance(source, new Scalar(item), end), false, false)
        && request(new Advance(source, new Produce(item, false), end), false, true)
        && request(new Advance(source, new Produce(item, true), end), true, true);
}

export function boundaryForms(): boolean {
    const top: uint32 = 0xffff_ffff;
    return !below.permits(0, 0) && through.permits(0, 0)
        && below.permits(2, 3) && through.permits(2, 3)
        && !below.permits(4, 3) && !through.permits(4, 3)
        && !below.permits(top, top) && through.permits(top, top);
}

// A failed end diverts the return to the saved error. Its own start records the same route.
export function cleanupForms(): boolean {
    let facts = new Facts(releaseFailureOnly);
    const error = new Id<Slot>(3);
    const failed = facts.routes.add(new Route(new Raising(error), null, new CallerError(error)));
    const release = facts.releases.add(new Release(new Id<Place>(0), new Id<TypeRow>(0), always, false));
    const work = new RunEnd(release);
    const action = facts.actions.add(new Action(rootScope(), work, null, new Possible(failed), new Run<FlagChange>(0, 0)));
    const result = new Void();
    const ordinary = facts.routes.add(new Route(new Returning(result), action, new Caller(result)));
    const start = facts.starts.add(new Start(new FailedEnd(action), null, null));
    facts.answers.append(new Possible(failed));
    const normal = facts.routes.at(ordinary);
    if (!is<Returning>(normal.reason) || !is<Caller>(normal.to)) return false;
    const first = normal.first;
    if (first === null) return false;
    const failure = facts.actions.at(first).failure;
    const answer = facts.answers.at(start);
    if (!is<Possible>(failure) || !is<Possible>(answer) || failure.route.position !== answer.route.position) return false;
    const route = facts.routes.at(failure.route);
    const to = route.to;
    const reason = route.reason;
    return route.first === null && is<Raising>(reason) && is<CallerError>(to)
        && reason.error.position === 3 && to.error.position === 3;
}

export function tableForms(): boolean {
    let types = new Types();
    const text = types.primitive(kindString);
    let items = new IdList<TypeRow>();
    items.append(text);
    const list = types.library(kindList, items);
    let results = new IdList<TypeRow>();
    results.append(types.primitive(kindVoid));
    const task = types.library(kindTask, results);
    let rows = new ProgramRows();
    rows.addEvidence(list, false, false);
    rows.addEvidence(task, false, false);
    rows.addCleanup(new Cleanup(task, null, new Run<CleanupPart>(0, 0)));
    const root = new Id<ModuleKey>(0);
    const language = new Id<ModuleKey>(1);
    rows.modules.append(new Module("demo", "main", "main.ts"));
    rows.modules.append(new Module("", "", ""));
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const a = rows.aliases.add(new ExportedAlias(root, "Names", list, origin));
    const b = rows.aliases.add(new ExportedAlias(root, "Labels", list, origin));
    let sites = new Table<Node, Site>();
    sites.append(new Site(root, 9, 12));
    let lines = createList<Lines>();
    let display = new Lines();
    display.begin(6);
    appendRow(lines, move(display));
    appendRow(lines, new Lines());
    const program = new Program(move(types), move(rows), move(sites), move(lines), null);
    if (program.rows.modules.at(root).language() || !program.rows.modules.at(language).language()) return false;
    if (program.rows.aliases.at(a).name !== "Names" || program.rows.aliases.at(b).name !== "Labels") return false;
    if (!program.rows.aliases.at(a).type.same(program.rows.aliases.at(b).type)) return false;
    const at = program.position(root, program.site(origin).start);
    if (at.line !== 1 || at.column !== 3 || !program.copies(text) || program.copies(list)) return false;
    const work = program.cleanup(task);
    return is<NoEnd>(program.cleanup(text)) && is<Storage>(program.cleanup(list))
        && is<Cleanup>(work) && work.type.same(task) && work.parts.count === 0;
}

export function constructorReceiver(): boolean {
    const form = constructorForm(new Id<Slot>(7));
    const self = form.receiver;
    return self !== null && self.position === 7 && !form.yields && !form.waits
        && ordinaryForm.receiver === null && taskForm.receiver === null && !form.same(ordinaryForm);
}

// The two empty lists have identical ranges but distinct destinations.
export function emptyEntries(): boolean {
    let rows = new BodyRows();
    rows.scopes.add(new ScopeMark());
    const mark = rows.loops.add(new LoopMark());
    const empty = new Block(0, 0);
    const origin = new Origin(new Id<Node>(0), roleWritten);
    let ops = new IdList<OperationRow>();
    ops.append(rows.operations.add(new OperationRow(origin, new Loop(mark, empty, empty))));
    const root = rows.block(ops);
    const slots = new Run<Slot>(0, 0);
    const body = new Body(move(rows), slots, slots, null, root);
    let facts = new Facts(releaseFailureOnly);
    facts.blocks = blockOccurrences(body);
    const checked = new Verified(move(body), move(facts));
    return checked.body.rootScope.position === 0 && checked.body.error === null
        && checked.facts.blocks.count() === 3 && checked.facts.blocks.at(new Id<Block>(1)).count === 0
        && checked.facts.blocks.at(new Id<Block>(2)).count === 0 && checked.flags().count === 0
        && checked.effect().same(releaseFailureOnly) && checked.facts.fails;
}

// Child order is written preorder, so the empty scope body comes before the empty loop step.
export function blockOrder(): boolean {
    let rows = new BodyRows();
    rows.scopes.add(new ScopeMark());
    const inner = rows.scopes.add(new ScopeMark());
    const mark = rows.loops.add(new LoopMark());
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const empty = new Block(0, 0);
    let ops = new IdList<OperationRow>();
    const scope = rows.operations.add(new OperationRow(origin, new Scope(inner, empty)));
    ops.append(scope);
    const round = rows.block(ops);
    ops.clear();
    const loop = rows.operations.add(new OperationRow(origin, new Loop(mark, round, empty)));
    ops.append(loop);
    const root = rows.block(ops);
    const slots = new Run<Slot>(0, 0);
    const body = new Body(move(rows), slots, slots, null, root);
    const tree = new Outline(body);
    const blocks = blockOccurrences(body);
    return tree.count() === 4 && tree.count() === blocks.count() && tree.inside(loop) === 1
        && tree.inside(scope) === 2 && tree.scope(inner) === 2 && tree.owner(3) === loop.position + 1
        && !tree.last(1) && tree.last(2) && tree.last(3) && blocks.at(new Id<Block>(1)).count === 1
        && blocks.at(new Id<Block>(2)).count === 0 && blocks.at(new Id<Block>(3)).count === 0;
}
