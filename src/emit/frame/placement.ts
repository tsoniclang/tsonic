import type { IdList } from "@base/identity/list";
import type { Call } from "@core/operations/call";
import { Error, type mut } from "@platform/core";
import { frameBody } from "@program/targets/control/frames";
import { runtimeFramecell } from "../../runtime/catalog.js";
import type { Expression } from "../../tree/expression.js";
import { frameType, storeType } from "../types/typing.js";
import { invoke0, invoke1, reference, typeValue } from "./expression.js";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";

// A cell belongs to one call site. The verified containment grant rules
// out a surviving earlier execution and any cycle of embedded frames.
export function giveFrame(frame: mut<Frame>, source: Source, operation: Call, inputs: mut<IdList<Expression>>): void {
    if (!source.layout.frames.inside(source.body, frame.current)) return;
    const body = frameBody(source.program, source.layout.bodies, operation);
    if (body === null) throw new Error("A contained call must have a known frame");
    const form = frameType(frame.link, body);
    const outside = storeType(frame.link, form, false);
    const make = typeValue(frame.link.tree, outside);
    const empty = invoke0(frame.link.tree, make);
    frame.link.inside = frame.suspends();
    const child = frameType(frame.link, body);
    const storage = storeType(frame.link, child, false);
    frame.link.inside = false;
    const slot = frame.enclosing("child", storage, empty);
    frame.retainCell(slot);
    const cell = frame.link.runtime(runtimeFramecell);
    const callee = reference(frame.link.tree, cell);
    inputs.append(invoke1(frame.link.tree, callee, slot));
}
