/** [lld]
 * Owns: Names for selected producer and resumable layouts.
 * Excludes: Deriving call chains, input ownership or resumption facts.
 */

import { design } from "../../design.js";
import { BindingRef } from "@core/bodies/structure";
import type { ClosureId } from "@core/storage/key";
import {
    type Signature,
    type SelectedBody,
    Host,
    Task,
    SequenceBody,
    AsyncSequence,
} from "@program/targets/control/bodies";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import { type borrow, type ImplicitlyCopyable, type mut, type uint32, is } from "@platform/core";
import type { List } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import type { ModuleId } from "@source/project";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import type { TakenNames } from "./taken.js";
import type { Use } from "@program/targets/control/events";

/** [lld] The arrow that a local names whose every use is a direct call, by `Storage.directCallOnly` and the declaration. It never becomes a value of its function type. */
export function directArrow(body: SelectedBody, id: BindingRef): ClosureId | null {
    design();
}

export const framesModule = "tsonic_frames";

export class FrameName implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly module: ModuleId;
    readonly name: string;
    readonly result: TypeId;
    constructor(body: uint32, module: ModuleId, name: string, result: TypeId) {
        design();
    }
}

/** [lld] Index the supplied grants at the creator for frame and input records independently. */
export class FrameOrigins {
    reads: Uint32Vector;
    changes: Uint32Vector;
    constructor(count: uint32) {
        design();
    }
    index(body: uint32, inputs: boolean): uint32 {
        design();
    }
    reading(body: uint32, inputs: boolean): boolean {
        design();
    }
    changing(body: uint32, inputs: boolean): boolean {
        design();
    }
}

/** [lld] Index names directly by the supplied Host number, including Forward.number. Use needsFrame and storage, without renumbering variants. */
export class FrameNames {
    /** [lld] Native record grants for the emitted frames. */
    origins: FrameOrigins;
    constructor(program: Program, order: OutputOrder, layout: Layout, names: mut<TakenNames>) {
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
    /** [lld] Return the native frame number of a selected body. */
    number(body: uint32, host: uint32 | null): uint32 {
        design();
    }
    /** [lld] Every task and every asynchronous sequence has a driver number. A producer with no executor still answers asks and close by that number. Synchronous sequences with their own direct entry stay outside dispatch. */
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

/** [lld] Use a native activation for SequenceBody, AsyncSequence or a Task with canSuspend. A task without a possible pause completes eagerly in the task ABI. Assign it a close dispatch number for its result, without declaring a suspended frame, step or origins. */
export function needsFrame(body: SelectedBody): boolean {
    design();
}

/** [lld] The exact source of a frame input. A Signature.homes target has priority. Otherwise a retained parameter or receiver names itself. The entry wrapper and field choice share this association. */
export function inputFor(sig: Signature, position: uint32): BindingRef | null {
    design();
}

/** [lld] Whether the loan needs no field, because it lends one whole owner that has a field of its own: the binding has no name, is only read, is a pointer in Mojo, and all of its support is this owner without a path. The frame names the field of the owner at every read. */
export function placeOnly(program: Program, body: SelectedBody, position: uint32): boolean {
    design();
}

/** [lld] Native fields cover inputs crossing from maker to step, selected suspended storage and captures. Supplied step arguments stay parameters. Frame origins include the stored result or item as well as the selected field contents. */
export function frameField(body: SelectedBody, position: uint32): boolean {
    design();
}

/** [lld] Return the index in the declared capture list for maker initialization and field selection. */
export function captureIndex(sig: Signature, position: uint32): uint32 | null {
    design();
}
