/** [lld]
 * Owns: Closed runtime operation selection.
 * Select the five numeric lane roles and retain the closed result extent on load and gather.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import { type RuntimeRole } from "@source/facts";

import type { ExternalId } from "@core/storage/key";
import type { mut } from "@platform/core";
import { Refusal } from "@program/targets/refusal";
import { type Effects } from "../../tree/routine.js";
import { Run } from "../../tree/run.js";
import type { Tree } from "../../tree/tree.js";
import type { Parameter } from "../../tree/type.js";

import { type Forms } from "../types/typing.js";

export function addresses(role: RuntimeRole | null): boolean {
    design();
}

/** [lld] When a failure retains the message and place, take independent String owners from their str loans. */
export function runtimeBody(
    tree: mut<Tree>,
    forms: Forms,
    id: ExternalId,
    inputs: Run<Parameter>,
    effects: Effects,
): Refusal | null {
    design();
}
