import { initializeFlags, projectCleanup } from "./cleanup/entries.js";
import { Task, type Domain } from "@program/targets/control/bodies";
import { is, type uint32, move, type mut } from "@platform/core";
import { eagerAnswer } from "./suspension/resume.js";
import { Handler, Protect, Return } from "../tree/statement.js";
import { Binding } from "../tree/binding.js";
import { take, reference, method0 } from "./frame/expression.js";
import { rowAt, rowCount } from "@platform/list";
import { plainType } from "../layout/shape.js";
import { settle } from "./expressions/places.js";
import type { Program } from "@program/rows/program";
import { needsFrame } from "../selection/frames.js";
import { guardFlagged, guardJumps, homes, retained, guardFinalizers } from "./frame/bindings.js";
import { Frame } from "./frame/frame.js";
import { Reading, selectedBody } from "./frame/source.js";
import { bindInputs, sourceRoutine } from "./routine.js";
import { orderOf } from "../selection/order.js";
import { Loose, splitsOf } from "../selection/splits.js";
import { joinParts, openParts } from "./slots/split.js";
import { writeStatement } from "./statements/statement.js";
import { writeSuspended } from "./types/activation.js";
import type { Selection } from "@program/targets/control/select";
import type { Routine } from "../tree/routine.js";
import type { Link } from "./frame/link.js";

export function writeBody(
    link: mut<Link>,
    program: Program,
    selection: Selection,
    number: uint32,
    domain: Domain,
): Routine {
    const body = selectedBody(selection, number, domain);
    const suspended = needsFrame(body);
    let order = orderOf(body);
    let storage = homes(link, body, order);
    const kept = retained(body, storage);
    const cleanup = projectCleanup(body, kept, link.layout.releasing.needsPlan);
    let loose = new Loose();
    guardFlagged(link, body, cleanup, storage, loose);
    guardJumps(link, body, order, storage);
    guardFinalizers(link, body, cleanup, order, storage);
    const reading = new Reading(program, body, move(cleanup));
    let frame = new Frame(link, body, move(storage), reading.cleanup);
    frame.splits = splitsOf(body, order, loose);
    frame.loose = move(loose);
    frame.order = move(order);
    frame.begin();
    const inputs = bindInputs(reading, frame);
    initializeFlags(reading, frame, suspended);
    if (suspended) {
        const routine = writeSuspended(reading, frame, inputs);
        frame.emission.check();
        return routine;
    }
    for (let i: uint32 = 0; i < rowCount(body.signature.homes); i += 1) {
        const init = rowAt(body.signature.homes, i);
        const from = frame.local(init.input);
        const value = plainType(reading.program, body.binding(init.home).type)
            ? from
            : method0(frame.link.tree, from, "copy");
        settle(reading, frame, init.home, value);
    }
    openParts(reading, frame);
    writeStatement(reading, frame, body.root);
    if (frame.passes()) {
        joinParts(reading, frame);
    }
    frame.emission.check();
    const code = frame.end();
    if (is<Task>(body.form) && (body.signature.fails || frame.raises)) {
        const failure = frame.link.tree.bindings.add(new Binding("failure"));
        frame.begin();
        const value = reference(frame.link.tree, failure);
        const moved = take(frame.link.tree, value);
        const answer = eagerAnswer(frame, moved, true);
        frame.statement(new Return(answer));
        const caught = frame.end();
        frame.begin();
        frame.statement(new Protect(code, new Handler(failure, caught), null));
        const wrapped = frame.end();
        return sourceRoutine(frame.link, body, inputs, wrapped);
    }
    return sourceRoutine(frame.link, body, inputs, code);
}
