import { IdList } from "@base/identity/list";
import { type ActionId, ByFlag, EndRemaining, Fields, IfReady, Lose, type RemainingParts, RunEnd, Select, Whole } from "@core/bodies/release";
import { Value } from "@core/bodies/ways";
import type { Projection } from "@program/targets/control/releases";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { Evaluate, Group, If, type Statement } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { fieldRow, slotValue } from "../values/place.js";
import { member } from "../frame/expression.js";
import type { Flags } from "./flags.js";
import { Chain, release, released } from "./release.js";

// The partition of an unpack and the detached interval of a collection
// operation are owned by that operation's native helper.
function remaining(frame: mut<Frame>, source: Source, parts: RemainingParts): void {
    const live = parts.live;
    if (!is<Whole | Fields>(live)) return;
    const type = source.slot(parts.source).type;
    if (!source.layout.releasing.has(type)) return;
    const value = slotValue(frame, source, parts.source);
    if (is<Whole>(live)) {
        const end = released(frame.link, source.program, source.layout, type, value);
        frame.statement(new Evaluate(end));
        return;
    }
    let chain = new Chain();
    for (let i: uint32 = 0; i < live.positions.count; i += 1) {
        const index = source.code.field(source.code.at(live.positions, i)).position;
        const field = fieldRow(source, type, index);
        if (!source.layout.releasing.has(field.type)) continue;
        const item = member(frame.link.tree, value, field.name);
        const end = released(frame.link, source.program, source.layout, field.type, item);
        chain.add(frame.link.tree, new Evaluate(end), source.layout.releasing.throws(field.type));
    }
    const statements = chain.finish(frame.link.tree);
    for (let i: uint32 = 0; i < statements.count(); i += 1) frame.include(statements.at(i));
}

// Keep the supplied half-open interval. Select's branches join at then.
// An Install is emitted by the write with its already evaluated location.
export function actions(frame: mut<Frame>, flags: Flags, first: ActionId | null, after: ActionId | null): IdList<Statement> {
    const source: borrow<Source> = flags.source;
    const projection: borrow<Projection> = flags.projection;
    let chain = new Chain();
    for (let id = first; id !== null; id = source.code.action(id).then) {
        if (after !== null && id.same(after)) break;
        const row = source.code.action(id);
        const work = row.work;
        if (!projection.work(id) && projection.changes(id).count() === 0) continue;
        if (is<Select>(work)) {
            const test = flags.value(frame.link.tree, work.flag);
            const yes = actions(frame, flags, work.yes, row.then);
            const no = actions(frame, flags, work.no, row.then);
            const left = frame.link.tree.block(yes);
            const right = frame.link.tree.block(no);
            chain.add(frame.link.tree, new If(test, left, right), projection.fails(id));
            continue;
        }
        frame.enter();
        flags.apply(frame, id);
        if (projection.work(id)) {
            if (is<RunEnd>(work)) {
                const step = source.code.release(work.step);
                // Native yield delivers and claims its value in one step.
                if (source.layout.releasing.has(step.type) && !is<IfReady>(step.when) && !source.iterator(step.place)) {
                    const end = release(frame, source, step, projection.fails(id));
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
        const rows = frame.leave();
        if (rows.count() === 0) continue;
        if (is<RunEnd>(work)) {
            const when = source.code.release(work.step).when;
            if (is<ByFlag>(when)) {
                const guard = flags.value(frame.link.tree, when.flag);
                const block = frame.link.tree.block(rows);
                chain.add(frame.link.tree, new If(guard, block, null), projection.fails(id));
                continue;
            }
        }
        if (rows.count() === 1) chain.include(rows.at(0), projection.fails(id));
        else {
            const block = frame.link.tree.block(rows);
            chain.add(frame.link.tree, new Group(null, block), projection.fails(id));
        }
    }
    return chain.finish(frame.link.tree);
}
