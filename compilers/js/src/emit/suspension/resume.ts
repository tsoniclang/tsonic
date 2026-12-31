import { type mut } from "@platform/core";
import { type Suspension } from "@program/targets/control/events";
import { complete } from "../cleanup/entries.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

export function suspend(frame: mut<Frame>, source: Source, waiting: Suspension): void {
    complete(frame, source, waiting.pending);
}

export function resume(frame: mut<Frame>, source: Source, waiting: Suspension): void {
    complete(frame, source, waiting.resume);
}
