import { IdList } from "@base/identity/list";
import { type ActionId, ByFlag, EndRemaining, IfReady, Lose, Possible, type RemainingParts, RunEnd, Select, type StartId, Whole } from "@core/bodies/release";
import type { ScopeId } from "@core/storage/marks";
import { ClosingBody, Raising, type Reason, Value } from "@core/bodies/ways";
import type { Projection } from "@program/targets/control/releases";
import type { Verified } from "@core/bodies/verified";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import { Binding } from "../../tree/binding.js";
import { Caught, Evaluate, Group, If, Protect, Raise, type Statement } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { slotValue } from "../values/place.js";
import { reference } from "../frame/expression.js";
import type { Routes } from "./routes.js";
import type { Flags } from "./flags.js";
import { release, released } from "./release.js";

// The collection operation handles a detached range. Partial fields have individual RunEnd actions.
function remaining(frame: mut<Frame>, source: Source, parts: RemainingParts): void {
    if (!is<Whole>(parts.live)) return;
    const type = source.slot(parts.source).type;
    if (!source.layout.releasing.has(type)) return;
    const value = slotValue(frame, source, parts.source);
    const end = released(frame.link, source.program, source.layout, type, value);
    frame.statement(new Evaluate(end));
}

// One start can cross an empty interval and then lose a payload at
// another cut in the very same scope. Keep the published order.
export function crossed(frame: mut<Frame>, routes: Routes, start: StartId, scope: ScopeId): IdList<Statement> {
    const code: borrow<Verified> = routes.flags.source.code;
    const answer = code.answer(start);
    let rows = new IdList<Statement>();
    if (!is<Possible>(answer)) return move(rows);
    const reason = code.route(answer.route).reason;
    const exits = code.exits(start);
    for (let i: uint32 = 0; i < exits.count; i += 1) {
        const exit = code.exit(code.at(exits, i));
        if (!exit.scope.same(scope)) continue;
        const group = actions(frame, routes, exit.first, exit.after, reason);
        for (let j: uint32 = 0; j < group.count(); j += 1) rows.append(group.at(j));
    }
    return move(rows);
}

// A throw from one end skips its success tail. Only the failed start
// supplies the next case of each enclosing scope and the local suffix.
function guarded(frame: mut<Frame>, routes: Routes, id: ActionId, work: Statement, preserve: boolean): Statement {
    const start = routes.failure(id);
    const scope = routes.flags.source.code.action(id).scope;
    frame.enter();
    routes.select(frame, start);
    routes.flags.apply(frame, start);
    const suffix = crossed(frame, routes, start, scope);
    for (let i: uint32 = 0; i < suffix.count(); i += 1) frame.include(suffix.at(i));
    const changes = frame.leave();
    if (changes.count() === 0 && !preserve) return work;
    let inside = new IdList<Statement>();
    inside.append(frame.link.tree.addStatement(work));
    const body = frame.link.tree.block(inside);
    let handler = new IdList<Statement>();
    for (let i: uint32 = 0; i < changes.count(); i += 1) handler.append(changes.at(i));
    if (preserve) return new Protect(body, new Caught(null, frame.link.tree.block(handler), null));
    const binding = frame.link.tree.bindings.add(new Binding("failure"));
    const error = reference(frame.link.tree, binding);
    handler.append(frame.link.tree.addStatement(new Raise(error)));
    return new Protect(body, new Caught(binding, frame.link.tree.block(handler), null));
}

function statement(frame: mut<Frame>, flags: Flags, id: ActionId, closing: boolean): void {
    const source: borrow<Source> = flags.source;
    const work = source.code.action(id).work;
    flags.apply(frame, id);
    if (!flags.projection.work(id)) return;
    if (is<RunEnd>(work)) {
        const step = source.code.release(work.step);
        // Native yield delivers and claims its value in one step.
        if (source.layout.releasing.has(step.type) && !is<IfReady>(step.when) && !source.iterator(step.place)) {
            const end = release(frame, source, step, flags.projection.fails(id), closing);
            frame.statement(end);
        }
    } else if (is<EndRemaining>(work)) remaining(frame, source, source.code.remaining(work.parts));
    else if (is<Lose>(work)) {
        const result = work.result;
        if (is<Value>(result) && source.layout.releasing.has(result.type)) {
            const value = slotValue(frame, source, result.slot);
            const end = released(frame.link, source.program, source.layout, result.type, value);
            frame.statement(new Evaluate(end));
        }
    }
}

// Install is emitted by the write with its already evaluated location.
export function actions(frame: mut<Frame>, routes: Routes, first: ActionId | null, after: ActionId | null, reason: Reason | null): IdList<Statement> {
    const source: borrow<Source> = routes.flags.source;
    const projection: borrow<Projection> = routes.flags.projection;
    let list = new IdList<Statement>();
    for (let id = first; id !== null; id = source.code.action(id).then) {
        if (after !== null && id.same(after)) break;
        const row = source.code.action(id);
        const work = row.work;
        if (!projection.work(id) && projection.changes(id).count() === 0) continue;
        if (is<Select>(work)) {
            const test = routes.flags.value(frame.link.tree, work.flag);
            const yes = actions(frame, routes, work.yes, row.then, reason);
            const no = actions(frame, routes, work.no, row.then, reason);
            const left = frame.link.tree.block(yes);
            const right = frame.link.tree.block(no);
            list.append(frame.link.tree.addStatement(new If(test, left, right)));
            continue;
        }
        frame.enter();
        statement(frame, routes.flags, id, is<ClosingBody>(reason));
        const rows = frame.leave();
        if (rows.count() === 0) continue;
        let preserve = false;
        let block: Statement = rows.count() === 1 ? frame.link.tree.statementAt(rows.at(0))
            : new Group(null, frame.link.tree.block(rows));
        if (is<RunEnd>(work)) {
            const step = source.code.release(work.step);
            const when = step.when;
            preserve = is<Raising>(reason) && source.expanded(step.place);
            if (is<ByFlag>(when)) {
                const guard = routes.flags.value(frame.link.tree, when.flag);
                block = new If(guard, frame.link.tree.block(rows), null);
            }
        }
        if (projection.fails(id)) block = guarded(frame, routes, id, block, preserve);
        list.append(frame.link.tree.addStatement(block));
    }
    return move(list);
}
