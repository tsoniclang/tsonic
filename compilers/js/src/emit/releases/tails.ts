import { Closed } from "../frame/closed.js";
import { IdList } from "@base/identity/list";
import {
    type ActionId,
    ByFlag,
    EndRemaining,
    IfReady,
    Install,
    Lose,
    Possible,
    type RemainingParts,
    RunEnd,
    Select,
    type StartId,
    Whole,
} from "@core/bodies/release";
import type { ScopeId } from "@core/storage/marks";
import { ClosingBody, Raising, type Reason, Value } from "@core/bodies/ways";
import type { Projection } from "@program/targets/control/releases";
import type { Verified } from "@core/bodies/verified";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import type { Block } from "../../tree/block.js";
import { Binding } from "../../tree/binding.js";
import { Caught, Evaluate, Group, If, Protect, Raise, type Statement } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { slotValue } from "../values/place.js";
import { reference } from "../frame/expression.js";
import { Chain, common } from "./chain.js";
import type { Routes } from "./routes.js";
import type { Flags } from "./flags.js";
import { release, released } from "./release.js";

// The collection operation handles a detached range. Partial fields have individual RunEnd actions.
function remaining(frame: mut<Frame>, source: Source, parts: RemainingParts): void {
    if (!is<Whole>(parts.live)) {
        return;
    }
    const type = source.slot(parts.source).type;
    if (!source.layout.releasing.has(type)) {
        return;
    }
    const value = slotValue(frame, source, parts.source);
    const end = released(frame.link, new Closed(source.program, source.layout, frame.executor), type, value);
    frame.statement(new Evaluate(end));
}

// One start can cross an empty interval and then lose a payload at
// another cut in the very same scope. Keep the published order.
export function crossed(frame: mut<Frame>, routes: Routes, start: StartId, scope: ScopeId): IdList<Statement> {
    const code: borrow<Verified> = routes.flags.source.code;
    const answer = code.answer(start);
    let rows = new IdList<Statement>();
    if (!is<Possible>(answer)) {
        return move(rows);
    }
    const reason = code.route(answer.route).reason;
    const exits = code.exits(start);
    for (let i: uint32 = 0; i < exits.count; i += 1) {
        const exit = code.exit(code.at(exits, i));
        if (!exit.scope.same(scope)) {
            continue;
        }
        const group = actions(frame, routes, exit.first, exit.after, reason);
        for (let j: uint32 = 0; j < group.count(); j += 1) {
            rows.append(group.at(j));
        }
    }
    return move(rows);
}

// The successful arms share their final Install, in the scope of later reads.
// A failed arm installs in its own catch before propagating the error.
export class Installation implements ImplicitlyCopyable {
    readonly store: Block;
    readonly failed: boolean;

    constructor(store: Block, failed: boolean) {
        this.store = store;
        this.failed = failed;
    }
}

// A failed Replace still owes the operation prefix, through Install.
// The enclosing native finally clauses perform their own scope intervals.
function beforeExit(frame: mut<Frame>, routes: Routes, start: StartId, store: Block): IdList<Statement> {
    const code: borrow<Verified> = routes.flags.source.code;
    const answer = code.answer(start);
    if (!is<Possible>(answer)) {
        throw new Error("Missing failed replacement route");
    }
    const exits = code.exits(start);
    const after = exits.count === 0 ? null : code.exit(code.at(exits, 0)).first;
    return actions(frame, routes, code.route(answer.route).first, after, new Installation(store, true));
}

// A throw from one end skips its success tail. Only the failed start
// supplies the next case of each enclosing scope and the local suffix.
function guarded(
    frame: mut<Frame>,
    routes: Routes,
    id: ActionId,
    work: Statement,
    context: Reason | Installation,
): Statement {
    const start = routes.failure(id);
    const source: borrow<Source> = routes.flags.source;
    const row = source.code.action(id);
    const step = row.work;
    const preserve = is<Raising>(context) && is<RunEnd>(step) && source.expanded(source.code.release(step.step).place);
    frame.enter();
    routes.select(frame, start);
    routes.flags.apply(frame, start);
    const suffix = is<Installation>(context)
        ? beforeExit(frame, routes, start, context.store)
        : crossed(frame, routes, start, row.scope);
    for (let i: uint32 = 0; i < suffix.count(); i += 1) {
        frame.include(suffix.at(i));
    }
    const changes = frame.leave();
    if (changes.count() === 0 && !preserve) {
        return work;
    }
    let inside = new IdList<Statement>();
    inside.append(frame.link.tree.addStatement(work));
    const body = frame.link.tree.block(inside);
    let handler = new IdList<Statement>();
    for (let i: uint32 = 0; i < changes.count(); i += 1) {
        handler.append(changes.at(i));
    }
    if (preserve) {
        return new Protect(body, new Caught(null, frame.link.tree.block(handler), null));
    }
    const binding = frame.link.tree.bindings.add(new Binding("failure"));
    const error = reference(frame.link.tree, binding);
    handler.append(frame.link.tree.addStatement(new Raise(error)));
    return new Protect(body, new Caught(binding, frame.link.tree.block(handler), null));
}

// JS owns the physical ends of known suppliers and iterator deliveries.
export function material(source: Source, projection: Projection, id: ActionId): boolean {
    if (projection.changes(id).count() !== 0) {
        return true;
    }
    if (!projection.work(id)) {
        return false;
    }
    const work = source.code.action(id).work;
    if (is<RunEnd>(work)) {
        const step = source.code.release(work.step);
        return !is<IfReady>(step.when) && !source.iterator(step.place) && source.ends(step.type, step.place);
    }
    if (is<Lose>(work)) {
        const result = work.result;
        return is<Value>(result) && source.ends(result.type, result.slot);
    }
    return true;
}

function statement(frame: mut<Frame>, flags: Flags, id: ActionId, context: Reason | Installation): void {
    const source: borrow<Source> = flags.source;
    const work = source.code.action(id).work;
    flags.apply(frame, id);
    if (!flags.projection.work(id)) {
        return;
    }
    if (is<RunEnd>(work)) {
        const step = source.code.release(work.step);
        // Native yield delivers and claims its value in one step.
        if (source.ends(step.type, step.place) && !is<IfReady>(step.when) && !source.iterator(step.place)) {
            const end = release(frame, source, step, flags.projection.fails(id), is<ClosingBody>(context));
            frame.statement(end);
        }
    } else if (is<Install>(work)) {
        if (!is<Installation>(context)) {
            throw new Error("Install without a prepared write");
        }
        if (!context.failed) {
            return;
        }
        for (let i: uint32 = 0; i < context.store.count; i += 1) {
            const store = frame.link.tree.identity(context.store, i);
            frame.include(store);
        }
    } else if (is<EndRemaining>(work)) {
        remaining(frame, source, source.code.remaining(work.parts));
    } else if (is<Lose>(work)) {
        const result = work.result;
        if (is<Value>(result) && source.ends(result.type, result.slot)) {
            const value = slotValue(frame, source, result.slot);
            const end = released(
                frame.link,
                new Closed(source.program, source.layout, frame.executor),
                result.type,
                value,
            );
            frame.statement(new Evaluate(end));
        }
    }
}

// An exit carries a reason. A replacement carries the prepared store.
export function actions(
    frame: mut<Frame>,
    routes: Routes,
    first: ActionId | null,
    after: ActionId | null,
    context: Reason | Installation,
): IdList<Statement> {
    const source: borrow<Source> = routes.flags.source;
    const projection: borrow<Projection> = routes.flags.projection;
    let list = new IdList<Statement>();
    const head = is<Installation>(context) ? null : common(routes, first, after);
    let chain: Chain | null = null;
    for (let id = first; id !== null; id = source.code.action(id).then) {
        if (after !== null && id.same(after)) {
            break;
        }
        const row = source.code.action(id);
        const work = row.work;
        if (!material(source, projection, id)) {
            continue;
        }
        if (is<Select>(work)) {
            const test = routes.flags.value(frame.link.tree, work.flag);
            const yes = actions(frame, routes, work.yes, row.then, context);
            const no = actions(frame, routes, work.no, row.then, context);
            const left = frame.link.tree.block(yes);
            const right = frame.link.tree.block(no);
            list.append(frame.link.tree.addStatement(new If(test, left, right)));
            continue;
        }
        frame.enter();
        statement(frame, routes.flags, id, context);
        const rows = frame.leave();
        if (rows.count() === 0) {
            continue;
        }
        // An Install can introduce a local next to its flag change.
        // Both belong to the enclosing block, including later uses of the local.
        if (is<Install>(work)) {
            for (let i: uint32 = 0; i < rows.count(); i += 1) {
                list.append(rows.at(i));
            }
            continue;
        }
        let block: Statement =
            rows.count() === 1 ? frame.link.tree.statementAt(rows.at(0)) : new Group(null, frame.link.tree.block(rows));
        if (is<RunEnd>(work)) {
            const step = source.code.release(work.step);
            const when = step.when;
            if (is<ByFlag>(when)) {
                const guard = routes.flags.value(frame.link.tree, when.flag);
                block = new If(guard, frame.link.tree.block(rows), null);
            }
        }
        if (head !== null && head.same(id)) {
            chain = new Chain(frame, list);
        }
        if (projection.fails(id)) {
            block = chain === null ? guarded(frame, routes, id, block, context) : chain.guard(frame, routes, id, block);
        }
        list.append(frame.link.tree.addStatement(block));
    }
    if (chain !== null) {
        const finish = chain.finish(frame);
        list.append(frame.link.tree.addStatement(finish));
    }
    return move(list);
}
