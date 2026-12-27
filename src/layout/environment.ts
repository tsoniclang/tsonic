import type { Body } from "@core/bodies/body";
import type { Program } from "@program/rows/program";
import type { Releasing } from "@program/targets/releasing";
import type { ClosureId } from "@core/storage/key";
import { type borrow, type uint32 } from "@platform/core";
import { concat, decimal } from "../platform/format.js";

export function environmentName(id: ClosureId): string { return concat("Captures_", decimal(id.position)); }

export function walks(program: Program, releasing: Releasing, id: ClosureId): boolean {
    const body: borrow<Body> = program.closure(id).code.body;
    for (let i: uint32 = 0; i < body.captures.count; i += 1) {
        const slot = body.slot(body.at(body.captures, i));
        if (slot.content.owned() && releasing.group(slot.type) !== null) return true;
    }
    return false;
}
