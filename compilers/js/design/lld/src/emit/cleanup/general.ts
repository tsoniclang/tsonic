import type { Action, StepRef } from "@program/targets/control/cleanup";
import type { Departure, EntryKey, Event } from "@program/targets/control/events";
import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

import type { Block } from "../../tree/block.js";
import type { ImplicitlyCopyable, mut } from "@platform/core";

export type ProtectWork = (
    frame: mut<Frame>,
    source: Source,
    body: Block,
    failure: Departure | Event,
    install: Block | null,
) => void;

export class GeneralRange implements ImplicitlyCopyable {
    readonly owner: EntryKey;
    readonly start: StepRef | null;
    readonly stop: StepRef | null;

    constructor(owner: EntryKey, start: StepRef | null, stop: StepRef | null) {
        design();
    }
}

/** [lld] Write the selected steps until the exclusive stop. End both arms at Guarded.join and emit its continuation once. Keep failure in its selected context. Install the prepared writes in place. At EndRange protect the supplied operation with the action failure. */
export function writeGeneral(
    frame: mut<Frame>,
    source: Source,
    range: GeneralRange,
    installation: Block | null,
    protect: ProtectWork,
): void {
    design();
}

/** [lld] Keep the failure explicit if it selects a finalizer row. Resolve the failed action through Cleanup.first. Use a native finally when both successors of a fallible end immediately install the same entry and failure has no other work outside active finalizers. */
export function installOnBoth(
    frame: Frame,
    source: Source,
    step: Action,
    failure: Departure,
    owner: EntryKey,
): boolean {
    design();
}
