import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { zeros } from "../../../src/base/identity/uint32-vector.js";
import type { Body } from "../../../src/core/bodies/body.js";
import { type Action, RunEnd } from "../../../src/core/bodies/release.js";
import { neverFails, type Verified } from "../../../src/core/bodies/verified.js";
import { FailedEnd, Possible, type Start, type StartId } from "../../../src/core/bodies/ways.js";
import { Advance, Element, Entry, Produce } from "../../../src/core/operations/control.js";
import type { ExternalKey, InstanceKey } from "../../../src/core/storage/key.js";
import type { Slot } from "../../../src/core/storage/slot.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../src/platform/list.js";
import { BodyList } from "../../../src/program/rows/body-list.js";
import { written } from "../../../src/program/rows/order.js";
import { Outline } from "../../../src/program/rows/outline.js";
import type { Program } from "../../../src/program/rows/program.js";
import type { Region } from "../../../src/program/targets/control/regions.js";
import { project, type Projection, type Retained } from "../../../src/program/targets/control/releases.js";
import { ByName, type Choice, select, Selection, SelectionIssue } from "../../../src/program/targets/selection/selection.js";
import { Supply } from "../../../src/program/targets/supply.js";
import { TypeContents } from "../../../src/program/types/type-contents.js";
import type { TypeRow } from "../../../src/types/rows/type-rows.js";

export function bodyCount(program: Program): uint32 { return new BodyList(program).count; }

function kept(code: Verified, all: boolean): List<Retained> {
    let result = createList<Retained>();
    if (all) {
        for (let i: uint32 = 0; i < code.actionCount(); i += 1) appendRow<Retained>(result, new Id<Action>(i));
    }
    return move(result);
}

export function retainedCount(program: Program, body: uint32, all: boolean): uint32 {
    const bodies = new BodyList(program);
    const code = bodies.code(program, body);
    const view = project(program, bodies, body, kept(code, all));
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
        const id = new Id<Action>(i);
        if (view.work(id) && is<RunEnd>(code.action(id).work)) count += 1;
    }
    return count;
}

// Compare every case with the original answer, independently of retained storage.
function covers(region: Region, id: StartId, answer: Possible): boolean {
    let found: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(region.cases); i += 1) {
        const item = rowAt(region.cases, i);
        if (item.number !== i) return false;
        for (let j: uint32 = 0; j < item.starts.count(); j += 1) {
            if (!item.starts.at(j).same(id)) continue;
            if (!item.answer.route.same(answer.route)) return false;
            found += 1;
        }
    }
    return found === 1;
}

// Each possible departure keeps its original destination even after a failing end.
function chosen(code: Verified, view: Projection, id: StartId, answer: Possible): boolean {
    const exits = code.exits(id);
    for (let j: uint32 = 0; j < exits.count; j += 1) {
        const exit = code.exit(code.at(exits, j));
        const region = view.region(exit.scope);
        if (region === null) {
            if (view.matters(id)) return false;
        } else if (!covers(region, id, answer)) return false;
    }
    const site = code.start(id).site;
    if (!is<FailedEnd>(site)) return true;
    const local = view.region(code.action(site.action).scope);
    return local !== null && covers(local, id, answer);
}

export function wrongIn(program: Program, body: uint32, all: boolean): string | null {
    const bodies = new BodyList(program);
    const code = bodies.code(program, body);
    const view = project(program, bodies, body, kept(code, all));
    const outline = new Outline(code.body);
    let seen = zeros(code.exitCount());
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const id = new Id<Start>(i);
        const answer = code.answer(id);
        const exits = code.exits(id);
        if (!is<Possible>(answer)) {
            if (view.matters(id) || exits.count !== 0) return "work on an impossible start";
            continue;
        }
        if (!chosen(code, view, id, answer)) return "missing case or different route";
        let block = outline.count();
        for (let j: uint32 = 0; j < exits.count; j += 1) {
            const index = code.at(exits, j);
            const exit = code.exit(index);
            if (!exit.start.same(id)) return "another start's exit";
            if (seen.at(index.position) !== 0) return "an exit twice";
            seen.replace(index.position, 1);
            if (outline.scope(exit.scope) > block) return "an outer scope comes first";
            block = outline.scope(exit.scope);
        }
    }
    for (let i: uint32 = 0; i < seen.count(); i += 1) if (seen.at(i) === 0) return "an exit is missing";
    for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
        const id = new Id<Action>(i);
        const action = code.action(id);
        if (view.fails(id) !== is<Possible>(action.failure)) return "different failure";
        if (all && is<RunEnd>(action.work) && !view.work(id)) return "lost retained end";
    }
    return null;
}

export function externalCount(program: Program): uint32 { return program.rows.externals.count(); }
export function externalName(program: Program, position: uint32): string { return program.rows.externals.at(new Id<ExternalKey>(position)).name; }

export class Links {
    ids: List<string>;

    constructor() { this.ids = createList<string>(); }
}
export function links(): Links { return new Links(); }
export function addLink(links: mut<Links>, id: string): void { appendRow(links.ids, id); }

// The links for all external functions of the program.
export function supply(program: Program, links: Links): Supply {
    let used = new IdList<ExternalKey>();
    for (let position: uint32 = 0; position < program.rows.externals.count(); position += 1) used.append(new Id<ExternalKey>(position));
    return new Supply(program, used, links.ids);
}
export function linkAt(supply: Supply, position: uint32): uint32 | null { return supply.at(position); }
export function linkedTwice(supply: Supply, position: uint32): boolean { return supply.repeated(position); }

class End {
    readonly body: string;
    readonly owner: string;
    readonly fails: boolean;

    constructor(body: string, owner: string, fails: boolean) {
        this.body = body;
        this.owner = owner;
        this.fails = fails;
    }
}

// For each named owner whose type can fail, the decision on its actual release.
export function endings(program: Program): List<End> {
    let result = createList<End>();
    const owners = new TypeContents(program);
    const bodies = new BodyList(program);
    for (let i: uint32 = 0; i < bodies.instances; i += 1) {
        const name = program.rows.instances.at(new Id<InstanceKey>(i)).name;
        const code: borrow<Verified> = bodies.code(program, i);
        const steps = project(program, bodies, i, kept(code, true));
        for (let j: uint32 = 0; j < code.actionCount(); j += 1) {
            const id = new Id<Action>(j);
            const work = code.action(id).work;
            if (!is<RunEnd>(work)) continue;
            const step = code.release(work.step);
            if (!owners.throws(step.type)) continue;
            const root = code.body.rows.places.at(step.place).root;
            if (!is<Id<Slot>>(root)) continue;
            const owner = code.body.rows.slots.at(root).name;
            if (owner === null || owner.text === null) continue;
            appendRow(result, new End(name, owner.text, steps.fails(id)));
        }
    }
    return move(result);
}

class Effect {
    readonly body: string;
    readonly fails: boolean;

    constructor(body: string, fails: boolean) {
        this.body = body;
        this.fails = fails;
    }
}

export function closedEffects(program: Program): List<Effect> {
    let result = createList<Effect>();
    for (let i: uint32 = 0; i < program.rows.instances.count(); i += 1) {
        const row = program.instance(new Id<InstanceKey>(i));
        appendRow(result, new Effect(row.name, !row.code.effect().same(neverFails)));
    }
    return move(result);
}

function named(program: Program, file: string, name: string): Selection {
    for (let i: uint32 = 0; i < program.entries(); i += 1) {
        const root = program.entry(i).root;
        if (program.module(root).name !== file) continue;
        let choices = createList<Choice>();
        appendRow<Choice>(choices, new ByName(root, name));
        let chosen = select(program, choices);
        if (is<SelectionIssue>(chosen)) throw new Error("Cannot select named entry");
        return move(chosen);
    }
    throw new Error("Missing entry module");
}

export function selectedBodies(program: Program, file: string, name: string): List<string> {
    const selected = named(program, file, name);
    let result = createList<string>();
    for (let i: uint32 = 0; i < selected.bodies.instances; i += 1) {
        if (selected.index.body(i)) appendRow(result, program.instance(new Id<InstanceKey>(i)).name);
    }
    return move(result);
}

export function selectedExternals(program: Program, file: string, name: string): List<string> {
    const selected = named(program, file, name);
    let result = createList<string>();
    let seen = zeros(program.types.count());
    for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
        const type = rowAt(selected.demand, i).subject;
        if (!is<Id<TypeRow>>(type) || seen.at(type.position) !== 0) continue;
        seen.replace(type.position, 1);
        const layout = program.classLayout(type);
        if (layout !== null && layout.form.external !== null) appendRow(result, layout.name);
    }
    return move(result);
}

class Traversal {
    readonly body: string;
    readonly item: string;

    constructor(body: string, item: string) {
        this.body = body;
        this.item = item;
    }
}

export function traversals(program: Program): List<Traversal> {
    let result = createList<Traversal>();
    for (let i: uint32 = 0; i < program.rows.instances.count(); i += 1) {
        const row = program.instance(new Id<InstanceKey>(i));
        const body: borrow<Body> = row.code.body;
        const order = written(body, body.root);
        for (let j: uint32 = 0; j < order.count(); j += 1) {
            const op = body.row(order.at(j)).operation;
            if (!is<Advance>(op)) continue;
            const item = op.item;
            const name = is<Element>(item) ? "Element" : is<Entry>(item) ? "Entry" : is<Produce>(item) ? "Produce" : "Scalar";
            appendRow(result, new Traversal(row.name, name));
        }
    }
    return move(result);
}
