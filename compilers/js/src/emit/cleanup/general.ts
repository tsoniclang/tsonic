import { bypassesCatch, dispatch, silentChain, soleInstall } from "../frame/events.js";
import { type Departure, EntryKey } from "@program/targets/control/events";
import { is } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Action, StepRef } from "@program/targets/control/cleanup";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

export function installOnBoth(
    frame: Frame,
    source: Source,
    step: Action,
    failure: Departure,
    owner: EntryKey,
): boolean {
    const successor = step.success;
    if (
        successor === null ||
        dispatch(frame, failure.arrival) !== null ||
        bypassesCatch(frame, failure) ||
        !soleInstall(source.cleanup, successor, owner)
    ) {
        return false;
    }
    const first = source.cleanup.first(failure.entry);
    if (!is<EntryKey>(first)) {
        return false;
    }
    const entry = rowAt(source.cleanup.entries, first.position);
    const start = entry.start;
    if (
        !is<StepRef>(start) ||
        rowCount(entry.sample) !== 0 ||
        rowCount(entry.changes) !== 0 ||
        entry.onFailure !== null ||
        !soleInstall(source.cleanup, start, owner)
    ) {
        return false;
    }
    const next = entry.success;
    return !is<EntryKey>(next) || silentChain(source.cleanup, next, frame.limits);
}
