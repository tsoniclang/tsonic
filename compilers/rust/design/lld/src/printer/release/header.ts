/** [lld]
 * Owns: Shared release signatures, calls and executor arguments.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../../design.js";
import { type mut, type uint32 } from "@platform/core";
import type { Writer } from "../writer.js";

export function endCall(fails: boolean, executor: boolean): string {
    design();
}

export function endTail(out: mut<Writer>, executor: boolean): void {
    design();
}

export function releaseHeader(
    out: mut<Writer>,
    name: string,
    fails: boolean,
    executor: string | null,
    changes: boolean,
): void {
    design();
}

export function queueName(group: uint32 | null): string {
    design();
}

export function header(
    out: mut<Writer>,
    name: string,
    fails: boolean,
    executor: string | null,
    group: uint32 | null,
): void {
    design();
}
