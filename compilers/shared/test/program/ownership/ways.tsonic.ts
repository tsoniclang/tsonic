import { selectedFacts } from "../selected-facts.tsonic.js";
import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { zeros } from "../../../src/base/identity/uint32-vector.js";
import type { Body, BodyRows } from "../../../src/core/bodies/body.js";
import {
    Action,
    AfterLoop,
    Caller,
    CallerError,
    Closer,
    EndRemaining,
    LoopStep,
    type Frame,
    Lose,
    Possible,
    Range,
    RemainingParts,
    RunEnd,
    type Start,
} from "../../../src/core/bodies/release.js";
import { neverFails, type Verified } from "../../../src/core/bodies/verified.js";
import { Fillers } from "../../../src/core/bodies/fillers.js";
import { BlockWalk } from "../../../src/core/bodies/walk.js";
import { Call } from "../../../src/core/operations/call.js";
import { jointActivation, stableArm, wholeBacking } from "../../../src/program/targets/control/storage.js";
import { Bound } from "../../../src/core/operations/compute.js";
import { Advance, Element, Produce } from "../../../src/core/operations/control.js";
import type { ExternalKey, InstanceKey } from "../../../src/core/storage/key.js";
import type { Slot } from "../../../src/core/storage/slot.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../src/platform/list.js";
import type { LoanFlow } from "../../../src/program/loans/flow.js";
import { BodyList } from "../../../src/program/rows/body-list.js";
import { written } from "../../../src/program/rows/order.js";
import { Outline } from "../../../src/program/rows/outline.js";
import type { Assembly, Program } from "../../../src/program/rows/program.js";
import { libraryEntries, readingSelection, readings } from "../bodies/coverage.tsonic.js";
import { Place } from "../../../src/core/storage/place.js";
import { compareStorage } from "./projection.tsonic.js";
import { Actions, type Retained } from "../../../src/program/targets/control/exits.js";
import { ByName, type Choice, type Facts, SelectionIssue } from "../../../src/program/targets/selection/facts.js";
import { Supply } from "../../../src/program/targets/supply.js";
import { TypeContents } from "../../../src/program/types/type-contents.js";
import { TypeRow } from "../../../src/types/rows/type-rows.js";

export function bodyCount(program: Program): uint32 {
    return new BodyList(program).count;
}

export function storageProofs(program: Program): List<string> {
    let result = createList<string>();
    const bodies = new BodyList(program);
    for (let position: uint32 = 0; position < bodies.count; position += 1) {
        const code = bodies.code(program, position);
        const fillers = new Fillers(code.body);
        let walk = new BlockWalk(code.body);
        while (walk.more()) {
            const block = walk.next(code.body).block;
            for (let n: uint32 = 0; n < block.count; n += 1) {
                const id = code.body.operation(block, n);
                if (!code.reached(id)) {
                    continue;
                }
                for (let i: uint32 = 0; i < n; i += 1) {
                    if (stableArm(code, block, i, n)) {
                        appendRow(result, "stable");
                    }
                }
                const op = code.body.row(id).operation;
                if (!is<Call>(op)) {
                    continue;
                }
                if (
                    jointActivation(code, fillers, id, 0, 0) ||
                    jointActivation(code, fillers, id, 0, op.inputs.count)
                ) {
                    throw new Error("An absent or repeated input cannot have a second grant");
                }
                if (jointActivation(code, fillers, id, 0, 1)) {
                    appendRow(result, "joint");
                }
                const uses = code.uses(id);
                for (let i: uint32 = 0; i < uses.count; i += 1) {
                    const use = code.use(code.at(uses, i));
                    if (wholeBacking(code, use) !== null) {
                        appendRow(result, "whole");
                    }
                }
            }
        }
    }
    return move(result);
}

function kept(code: Verified, all: boolean): List<Retained> {
    let result = createList<Retained>();
    if (all) {
        for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
            appendRow<Retained>(result, new Id<Action>(i));
        }
    }
    return move(result);
}

export function retainedCount(program: Program, body: uint32, all: boolean): uint32 {
    const bodies = new BodyList(program);
    const code = bodies.code(program, body);
    const view = new Actions(program, code, kept(code, all), null);
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
        const id = new Id<Action>(i);
        if (view.work(id) && is<RunEnd>(code.action(id).work)) {
            count += 1;
        }
    }
    return count;
}

// Compare the original exits as well as the view. All indices are local to this body.
function wrong(program: Program, bodies: BodyList, body: uint32, list: List<Retained>): string | null {
    const code = bodies.code(program, body);
    const outline = new Outline(code.body);
    let seen = zeros(code.exitCount());
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const id = new Id<Start>(i);
        const exits = code.exits(id);
        if (!is<Possible>(code.answer(id)) && exits.count !== 0) {
            return "exit on an impossible start";
        }
        let block = outline.count();
        for (let j: uint32 = 0; j < exits.count; j += 1) {
            const index = code.at(exits, j);
            const exit = code.exit(index);
            if (!exit.start.same(id)) {
                return "another start's exit";
            }
            if (seen.at(index.position) !== 0) {
                return "an exit twice";
            }
            seen.replace(index.position, 1);
            if (outline.scope(exit.scope) > block) {
                return "an outer scope comes first";
            }
            block = outline.scope(exit.scope);
        }
    }
    for (let i: uint32 = 0; i < seen.count(); i += 1) {
        if (seen.at(i) === 0) {
            return "an exit is missing";
        }
    }
    return compareStorage(program, code, list);
}

// Replay both binding demands through each public entry. The shared
// reader checks each entry key, scope, destination and effective step.
export function comparePlans(assembly: mut<Assembly>): void {
    const roots = libraryEntries(assembly);
    const count: uint32 = roots === null ? 1 : roots;
    for (let i: uint32 = 0; i < count; i += 1) {
        const selected = readingSelection(assembly, roots === null ? null : i);
        const rows = readings(assembly, selected);
        if (rowCount(rows) === 0) {
            throw new Error("Missing selected cleanup body");
        }
    }
}

export function wrongIn(program: Program, body: uint32, all: boolean): string | null {
    const bodies = new BodyList(program);
    return wrong(program, bodies, body, kept(bodies.code(program, body), all));
}

function one(program: Program, bodies: BodyList, body: uint32, id: Retained): string | null {
    let list = createList<Retained>();
    appendRow<Retained>(list, id);
    return wrong(program, bodies, body, list);
}

// Exercise each domain in isolation. Sample the first end and the last step
// so that retaining a step does not stand for all ends of its type.
export function individual(program: Program, body: uint32): string | null {
    const bodies = new BodyList(program);
    const code = bodies.code(program, body);
    let place = false;
    let whole = false;
    let range = false;
    let step: Id<Action> | null = null;
    for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
        const id = new Id<Action>(i);
        const work = code.action(id).work;
        if (is<RunEnd>(work) || is<EndRemaining>(work) || is<Lose>(work)) {
            step = id;
        }
        if (!place && is<RunEnd>(work)) {
            place = true;
            const end = code.release(work.step);
            const byPlace = one(program, bodies, body, end.place);
            if (byPlace !== null) {
                return byPlace;
            }
            const byType = one(program, bodies, body, code.body.place(end.place).type);
            if (byType !== null) {
                return byType;
            }
        }
        if (is<EndRemaining>(work)) {
            const bounded = is<Range>(code.remaining(work.parts).live);
            if (bounded ? range : whole) {
                continue;
            }
            if (bounded) {
                range = true;
            } else {
                whole = true;
            }
            const parts = one(program, bodies, body, work.parts);
            if (parts !== null) {
                return parts;
            }
        }
    }
    return step === null ? null : one(program, bodies, body, step);
}

// These are exactly one beyond each body's last valid id.
export function pastAction(program: Program, body: uint32): string | null {
    const bodies = new BodyList(program);
    return one(program, bodies, body, new Id<Action>(bodies.code(program, body).actionCount()));
}

export function pastParts(program: Program, body: uint32): string | null {
    const bodies = new BodyList(program);
    return one(program, bodies, body, new Id<RemainingParts>(bodies.code(program, body).remainingCount()));
}

export function pastPlace(program: Program, body: uint32): string | null {
    const bodies = new BodyList(program);
    return one(program, bodies, body, new Id<Place>(bodies.code(program, body).body.placeCount()));
}

export function pastType(program: Program, body: uint32): string | null {
    const bodies = new BodyList(program);
    return one(program, bodies, body, new Id<TypeRow>(program.types.count()));
}

export function externalCount(program: Program): uint32 {
    return program.rows.externals.count();
}
export function externalName(program: Program, position: uint32): string {
    return program.rows.externals.at(new Id<ExternalKey>(position)).name;
}

export class Links {
    ids: List<string>;

    constructor() {
        this.ids = createList<string>();
    }
}
export function links(): Links {
    return new Links();
}
export function addLink(links: mut<Links>, id: string): void {
    appendRow(links.ids, id);
}

// The links for all external functions of the program.
export function supply(program: Program, links: Links): Supply {
    let used = new IdList<ExternalKey>();
    for (let position: uint32 = 0; position < program.rows.externals.count(); position += 1) {
        used.append(new Id<ExternalKey>(position));
    }
    return new Supply(program, used, links.ids);
}
export function linkAt(supply: Supply, position: uint32): uint32 | null {
    return supply.at(position);
}
export function linkedTwice(supply: Supply, position: uint32): boolean {
    return supply.repeated(position);
}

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
        const steps = new Actions(program, code, kept(code, true), null);
        for (let j: uint32 = 0; j < code.actionCount(); j += 1) {
            const id = new Id<Action>(j);
            const work = code.action(id).work;
            if (!is<RunEnd>(work)) {
                continue;
            }
            const step = code.release(work.step);
            if (!owners.throws(code.body.place(step.place).type)) {
                continue;
            }
            const root = code.body.rows.places.at(step.place).root;
            if (!is<Id<Slot>>(root)) {
                continue;
            }
            const owner = code.body.rows.slots.at(root).name;
            if (owner === null || owner.text === null) {
                continue;
            }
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

function named(program: Program, file: string, name: string): Facts {
    for (let i: uint32 = 0; i < program.entries(); i += 1) {
        const root = program.entry(i).root;
        if (program.module(root).name !== file) {
            continue;
        }
        let choices = createList<Choice>();
        appendRow<Choice>(choices, new ByName(root, name));
        let chosen = selectedFacts(program, choices);
        if (is<SelectionIssue>(chosen)) {
            throw new Error("Cannot select named entry");
        }
        return move(chosen);
    }
    throw new Error("Missing entry module");
}

export function selectedBodies(program: Program, file: string, name: string): List<string> {
    const selected = named(program, file, name);
    let result = createList<string>();
    for (let i: uint32 = 0; i < selected.bodies.instances; i += 1) {
        if (selected.index.body(i)) {
            appendRow(result, program.instance(new Id<InstanceKey>(i)).name);
        }
    }
    return move(result);
}

export function selectedExternals(program: Program, file: string, name: string): List<string> {
    const selected = named(program, file, name);
    let result = createList<string>();
    let seen = zeros(program.types.count());
    for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
        const type = rowAt(selected.demand, i).subject;
        if (!is<Id<TypeRow>>(type) || seen.at(type.position) !== 0) {
            continue;
        }
        seen.replace(type.position, 1);
        const layout = program.classLayout(type);
        if (layout !== null && layout.form.external !== null) {
            appendRow(result, layout.name);
        }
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
            if (!is<Advance>(op)) {
                continue;
            }
            const item = op.item;
            const name = is<Element>(item) ? "Element" : is<Produce>(item) ? "Produce" : "Scalar";
            appendRow(result, new Traversal(row.name, name));
        }
    }
    return move(result);
}

// Ordinary emission and test emission make a decision on the same closed Bound.
export function elementChecks(program: Program, name: string): List<boolean> {
    let result = createList<boolean>();
    for (let i: uint32 = 0; i < program.rows.instances.count(); i += 1) {
        const row = program.instance(new Id<InstanceKey>(i));
        if (row.name !== name) {
            continue;
        }
        const body: borrow<Body> = row.code.body;
        const order = written(body, body.root);
        for (let j: uint32 = 0; j < order.count(); j += 1) {
            const id = order.at(j);
            if (!row.code.reached(id)) {
                continue;
            }
            const op = body.row(id).operation;
            if (!is<Bound>(op)) {
                continue;
            }
            appendRow(result, op.check(false));
            appendRow(result, op.check(true));
        }
    }
    return move(result);
}

// Both exports use the same field and the same reader. Look through every
// body, even an unselected one, so an extra incoming edge is observable.
export function selectedOrigins(program: Program, entry: string): List<string> {
    const selected = named(program, "entry", entry);
    const flow: borrow<LoanFlow> = selected.loans;
    let marks = zeros(flow.nodes.count());
    for (let i: uint32 = 0; i < selected.bodies.count; i += 1) {
        const rows: borrow<BodyRows> = selected.bodies.code(program, i).body.rows;
        for (let n: uint32 = 0; n < rows.slots.count(); n += 1) {
            const slot = new Id<Slot>(n);
            const name = rows.slots.at(slot).name;
            if (name !== null && name.text !== null && name.text === "watched") {
                marks.replace(flow.nodes.slot(i, slot), 1);
            }
        }
    }
    flow.towardsOrigins(marks, zeros(flow.edgeCount()));
    let origins = createList<string>();
    for (let i: uint32 = 0; i < selected.bodies.count; i += 1) {
        const rows: borrow<BodyRows> = selected.bodies.code(program, i).body.rows;
        for (let n: uint32 = 0; n < rows.slots.count(); n += 1) {
            const slot = new Id<Slot>(n);
            const name = rows.slots.at(slot).name;
            if (name === null || name.text === null || marks.at(flow.nodes.slot(i, slot)) === 0) {
                continue;
            }
            if (name.text === "left" || name.text === "right") {
                appendRow(origins, name.text);
            }
        }
    }
    return move(origins);
}

export function deviceUses(program: Program, entry: string): List<string> {
    const selected = named(program, "entry", entry);
    let result = createList<string>();
    for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
        const demand = rowAt(selected.demand, i);
        const id = demand.subject;
        if (!is<Id<ExternalKey>>(id)) {
            continue;
        }
        appendRow(result, demand.reason);
        appendRow(result, program.external(id).name);
    }
    return move(result);
}

export function selectedDevices(program: Program, entry: string): uint32 {
    return named(program, "entry", entry).kernels.devices.count();
}

function isOwner(code: Verified, place: Id<Place>): boolean {
    const root = code.body.place(place).root;
    if (!is<Id<Slot>>(root)) {
        return false;
    }
    const name = code.body.slot(root).name;
    return name !== null && name.text !== null && name.text === "owner";
}

// A storage-only action remains a logical end even when the pause has
// already discharged its physical work. Observe both facts independently.
export function pauseOwner(program: Program): List<string> {
    const bodies = new BodyList(program);
    const body = bodies.instance(program.entry(0).instance);
    const code: borrow<Verified> = bodies.code(program, body);
    if (code.frameRowCount() !== 1) {
        throw new Error("Expected one wait");
    }
    const frame = code.frameRow(new Id<Frame>(0));
    let result = createList<string>();
    for (let i: uint32 = 0; i < frame.live.count; i += 1) {
        const live = code.livePlace(code.at(frame.live, i));
        if (live.owner && isOwner(code, live.place)) {
            appendRow(result, "live");
        }
    }
    const close = code.answer(frame.close);
    if (!is<Possible>(close)) {
        throw new Error("Expected a close");
    }
    const ordinary = new Actions(program, code, createList<Retained>(), null);
    const physical = new Actions(program, code, kept(code, true), null);
    for (let id = code.route(close.route).first; id !== null; id = code.action(id).then) {
        const work = code.action(id).work;
        if (!is<RunEnd>(work)) {
            continue;
        }
        const end = code.release(work.step);
        if (!isOwner(code, end.place)) {
            continue;
        }
        appendRow(result, end.plain ? "storage" : "cleanup");
        if (ordinary.work(id)) {
            appendRow(result, "required");
        }
        if (physical.work(id)) {
            appendRow(result, "retained");
        }
    }
    return move(result);
}

// Keep both the invoking start and the release identity. A shared end can
// return to different destinations but has just one failure continuation.
class Departure {
    readonly start: uint32;
    readonly destination: string;
    readonly action: uint32;
    readonly failure: uint32 | null;

    constructor(start: uint32, destination: string, action: uint32, failure: uint32 | null) {
        this.start = start;
        this.destination = destination;
        this.action = action;
        this.failure = failure;
    }
}

export function ownerEnds(program: Program): List<Departure> {
    const bodies = new BodyList(program);
    const code: borrow<Verified> = bodies.code(program, bodies.instance(program.entry(0).instance));
    let result = createList<Departure>();
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const answer = code.answer(new Id<Start>(i));
        if (!is<Possible>(answer)) {
            continue;
        }
        const route = code.route(answer.route);
        const to = route.to;
        const destination = is<Caller>(to)
            ? "return"
            : is<CallerError>(to)
              ? "error"
              : is<Closer>(to)
                ? "close"
                : is<AfterLoop>(to)
                  ? "break"
                  : is<LoopStep>(to)
                    ? "step"
                    : "other";
        for (let id = route.first; id !== null; id = code.action(id).then) {
            const action = code.action(id);
            const work = action.work;
            if (!is<RunEnd>(work) || !isOwner(code, code.release(work.step).place)) {
                continue;
            }
            const failure = action.failure;
            const where = is<Possible>(failure) ? failure.route.position : null;
            appendRow(result, new Departure(i, destination, id.position, where));
        }
    }
    return move(result);
}
