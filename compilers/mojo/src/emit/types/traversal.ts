import { conventionChange } from "../../tree/type.js";
import { Method } from "../../tree/item.js";
import { SequenceBody, AsyncSequence, type SelectedBody } from "@program/targets/control/bodies";
import { is, Error, type uint32 } from "@platform/core";
import { concat, decimal } from "../../platform/format.js";
import { Routine } from "../../tree/routine.js";

export function inputField(position: uint32): string {
    return concat("input_", decimal(position));
}

export function traversal(body: SelectedBody, step: Routine): Method {
    const form = body.form;
    if (!is<SequenceBody>(form) && !is<AsyncSequence>(form)) {
        throw new Error("Expected a selected producer");
    }
    return new Method("step", conventionChange, null, step);
}
