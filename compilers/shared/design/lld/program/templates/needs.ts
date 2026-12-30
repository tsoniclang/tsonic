/** [lld]
 * Responsibility: What a range of source needs before its types can be checked, in source order
 */

import type { Reports } from "../../diagnostics/reports.js";
import { design } from "../../design.js";
import type { Types } from "../../types/formation/formation.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Question } from "../applications/translation.js";
import { type Step } from "./dependencies.js";

export function decides(types: Types, type: TypeId): boolean {
    design();
}

export class Needs {
    constructor(owner: DeclarationId) {
        design();
    }

    // [lld] Schedule associated dependencies in the containing request's
    // [lld] environment before checking its initializer. Reuse the same work
    // [lld] stack and cycle detection as direct requests.
    question(
        this: mut<Needs>,
        bindings: Bindings,
        tasks: mut<HeaderTasks>,
        step: Question,
        subject: NodeId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    locals(this: mut<Needs>, bindings: Bindings, first: uint32, end: uint32, needed: boolean): void {
        design();
    }

    scan(this: mut<Needs>, bindings: Bindings, tasks: HeaderTasks, first: uint32, end: uint32): void {
        design();
    }

    refuse(tasks: mut<HeaderTasks>): void {
        design();
    }

    push(work: mut<List<Step>>): void {
        design();
    }
}

export const running: uint32 = 0;

export function outlook(bindings: Bindings, tasks: HeaderTasks, node: NodeId, needed: boolean): uint32 {
    design();
}
