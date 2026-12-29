/** [lld]
 * Owns: Names for selected producer and resumable layouts.
 * Excludes: Deriving call chains, input ownership or resumption facts.
 */

import { design } from "../../design.js";
import { type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { type List } from "@platform/list";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import type { ModuleId } from "@source/project";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import type { HostInstances } from "./kernels.js";
import type { TakenNames } from "./taken.js";

export const framesModule = "tsonic_frames";

/** [lld] Use a native activation for SequenceBody, AsyncSequence or a Task with canSuspend. A task without a possible pause completes eagerly in the task ABI. */
export function needsFrame(body: SelectedBody): boolean {
    design();
}

export class FrameName implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly module: ModuleId;
    readonly name: string;
    readonly step: string;
    run: string | null;
    inputs: string | null;
    readonly result: TypeId;

    constructor(body: uint32, module: ModuleId, name: string, step: string, result: TypeId) {
        design();
    }
}

/** [lld] Allocate names from the selected form, suspension and storage answers. */
export class FrameNames {
    constructor(program: Program, order: OutputOrder, layout: Layout, names: mut<TakenNames>, variants: HostInstances) {
        design();
    }

    count(): uint32 {
        design();
    }
    row(position: uint32): borrow<FrameName, this> {
        design();
    }
    has(body: uint32): boolean {
        design();
    }

    at(body: uint32): borrow<FrameName, this> {
        design();
    }

    number(body: uint32, host: uint32 | null): uint32 {
        design();
    }

    dispatched(program: Program, layout: Layout, position: uint32): boolean {
        design();
    }

    closesInline(program: Program, layout: Layout): boolean {
        design();
    }

    stepped(program: Program, layout: Layout): boolean {
        design();
    }

    nativeSource(type: TypeId): boolean {
        design();
    }

    of(type: TypeId): List<uint32> {
        design();
    }
}
