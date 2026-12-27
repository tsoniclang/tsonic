import { Id } from "../../../src/base/identity/id.js";
import type { Action } from "../../../src/core/bodies/release.js";
import { type Start, Possible, type Answer } from "../../../src/core/bodies/ways.js";
import type { OperationRow } from "../../../src/core/operations/operation.js";
import type { ScopeMark } from "../../../src/core/storage/marks.js";
import { is, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, rowAt, rowCount } from "../../../src/platform/list.js";
import { BodyList } from "../../../src/program/rows/body-list.js";
import { Frames, frameBody, makerOf } from "../../../src/program/targets/control/frames.js";
import { Stays } from "../../../src/program/targets/control/stays.js";
import { Fillers } from "../../../src/core/bodies/fillers.js";
import { Call } from "../../../src/core/operations/call.js";
import { project, type Retained } from "../../../src/program/targets/control/releases.js";
import { ticketProgram } from "./ticket.tsonic.js";

function same(left: Answer, right: Answer): boolean {
    return is<Possible>(left) && is<Possible>(right) && left.route.same(right.route);
}

export function unknownBody(): boolean {
    const program = ticketProgram();
    return project(program, new BodyList(program), 1, createList<Retained>()).work(new Id<Action>(0));
}

export function ticketControl(mode: string): boolean {
    const program = ticketProgram();
    const bodies = new BodyList(program);
    const code = bodies.code(program, 0);
    let keep = createList<Retained>();
    if (mode !== "none") appendRow<Retained>(keep, new Id<Action>(0));
    if (mode === "all") appendRow<Retained>(keep, new Id<Action>(1));
    const p = project(program, bodies, 0, keep);
    for (let n: uint32 = 0; n < 2; n += 1) {
        const action = new Id<Action>(n);
        if (!p.work(action) || p.fails(action)) return false;
    }
    const awaitId = new Id<OperationRow>(11);
    const close = code.frame(code.facts.pool.at(code.starts(awaitId), 3)).close;
    if (!p.matters(close)) return false;
    const inner = p.region(new Id<ScopeMark>(4));
    if (inner === null || inner.first > 1 || inner.after !== 2) return false;
    const root = p.region(new Id<ScopeMark>(0));
    if (root === null || root.first !== 0 || root.after !== 1) return false;
    if (rowCount(root.cases) < 3) return false;
    let seen: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(root.cases); i += 1) {
        const item = rowAt(root.cases, i);
        if (item.number !== i || item.starts.count() === 0) return false;
        for (let j: uint32 = 0; j < item.starts.count(); j += 1) {
            const start: Id<Start> = item.starts.at(j);
            if (!same(item.answer, code.answer(start))) return false;
            seen += 1;
        }
    }
    return seen >= 3 && p.flags(new Id<ScopeMark>(0)).count() === 0 && p.changes(close).count() === 0;
}

export function tickFrame(): boolean {
    const program = ticketProgram();
    const bodies = new BodyList(program);
    const code = bodies.code(program, 0);
    const call = new Id<OperationRow>(10);
    const tick = code.body.row(call).operation;
    if (!is<Call>(tick)) return false;
    const slot = tick.result;
    if (slot === null || frameBody(program, bodies, tick) !== null) return false;
    const source = makerOf(code.body, new Fillers(code.body.rows), slot);
    if (source === null || !source.same(call)) return false;
    const frames = new Frames(program, bodies);
    const stays = new Stays(code);
    return stays.inside(program, call) && !frames.inside(0, call) && frames.circle(0) === null;
}
