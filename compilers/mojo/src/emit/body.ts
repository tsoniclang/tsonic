import type { Program } from "@program/rows/program";
import { move, type mut, type uint32 } from "@platform/core";
import { needsFrame } from "../selection/frames.js";
import { projectCleanup } from "./cleanup/entries.js";
import { homes, retained } from "./frame/bindings.js";
import { Frame } from "./frame/frame.js";
import { Reading, selectedBody } from "./frame/source.js";
import { bindInputs, sourceRoutine } from "./routine.js";
import { writeStatement } from "./statements/statement.js";
import { writeSuspended } from "./types/activation.js";
import type { Domain } from "@program/targets/control/bodies";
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
    const storage = homes(link, body);
    const kept = retained(body, storage);
    const cleanup = projectCleanup(body, kept);
    const reading = new Reading(program, body, move(cleanup));
    let frame = new Frame(link, body, move(storage));
    const inputs = bindInputs(reading, frame);
    frame.begin();
    if (suspended) {
        return writeSuspended(reading, frame, inputs);
    }
    writeStatement(reading, frame, body.root);
    const code = frame.end();
    return sourceRoutine(frame.link, body, inputs, code);
}
