import { initializeFlags, projectCleanup } from "./cleanup/entries.js";
import { Host, Task, type Domain } from "@program/targets/control/bodies";
import { is, type uint32, move, type mut } from "@platform/core";
import { eagerAnswer } from "./cleanup/route.js";
import { Handler, Protect, Return } from "../tree/statement.js";
import { Binding } from "../tree/binding.js";
import { take, reference } from "./frame/expression.js";
import { rowAt, rowCount } from "@platform/list";
import { copiedRead, settle } from "./expressions/places.js";
import type { Program } from "@program/rows/program";
import { needsFrame } from "../selection/frames.js";
import { guardFlagged, guardJumps, guardLent, homes, nameFields, retained, guardFinalizers } from "./frame/bindings.js";
import { Frame } from "./frame/frame.js";
import { Reading } from "./frame/source.js";
import { bindInputs, sourceRoutine } from "./routine.js";
import { Loose, splitsOf } from "../selection/flow/splits.js";
import { joinParts, openParts } from "./slots/split.js";
import { writeStatement } from "./statements/statement.js";
import { writeSuspended } from "./types/activation.js";
import type { Selection } from "@program/targets/publication/select";
import type { Routine } from "../tree/routine.js";
import type { Link } from "./frame/link.js";

export function writeBody(
    link: mut<Link>,
    program: Program,
    selection: Selection,
    number: uint32,
    domain: Domain,
): Routine {
    // A body for the host is written once, with the parameters of its declaration.
    const body = is<Host>(domain) ? link.layout.body(number) : selection.body(number, domain);
    const suspended = needsFrame(body);
    let storage = homes(link, body);
    const kept = retained(body, storage);
    const cleanup = projectCleanup(body, kept, link.layout.releasing.needsPlan);
    let loose = new Loose();
    guardFlagged(link, body, cleanup, storage, loose);
    guardJumps(link, body, storage);
    guardLent(link, body, storage);
    guardFinalizers(link, body, cleanup, storage);
    if (suspended) {
        nameFields(body, cleanup, storage, link.names.spelling);
    }
    const reading = new Reading(program, body, move(cleanup));
    const splits = splitsOf(body, link.names.records.order(body), loose);
    let frame = new Frame(link, body, move(storage), reading.cleanup);
    frame.splits = move(splits);
    frame.loose = move(loose);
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
        const value = copiedRead(reading, frame, body.binding(init.home).type, from, true);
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
        const from = frame.resultOrigin;
        return sourceRoutine(frame.link, body, inputs, wrapped, from);
    }
    const from = frame.resultOrigin;
    return sourceRoutine(frame.link, body, inputs, code, from);
}
