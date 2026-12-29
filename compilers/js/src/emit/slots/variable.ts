import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ScopeId } from "@core/storage/marks";
import type { OperationId } from "@core/operations/operation";
import { type Slot, type SlotId, SlotUse } from "@core/storage/slot";
import { is, type mut, type uint32 } from "@platform/core";
import { Frame } from "../frame/frame.js";
import type { Homes } from "./homes.js";
import type { Levels, Spot } from "./levels.js";
import { declare } from "./result.js";
import { Source } from "../frame/source.js";

// For each operation the slots that are declared before it, as a list through the slots.
export class Declarations {
    // One more than a slot, or zero.
    private first: Uint32Vector;
    private next: Uint32Vector;
    // For each scope the slots that are declared before its `try`.
    private outside: Uint32Vector;

    constructor(source: Source, levels: Levels, homes: Homes) {
        const slots = source.code.body.slotCount();
        this.first = zeros(source.code.body.operationCount());
        this.next = zeros(slots);
        this.outside = zeros(source.code.body.scopeCount());
        for (let position = slots; position > 0; position -= 1) {
            const slot = new Id<Slot>(position - 1);
            if (!declared(source, homes, slot)) {
                continue;
            }
            const home = homes.at(slot);
            if (home === null || home.starts) {
                continue;
            }
            this.add(levels, slot, home.spot);
        }
    }

    private add(this: mut<Declarations>, levels: Levels, slot: SlotId, spot: Spot): void {
        const scope = levels.begins(spot);
        if (scope !== null) {
            this.next.replace(slot.position, this.outside.at(scope.position));
            this.outside.replace(scope.position, slot.position + 1);
            return;
        }
        const operation = levels.at(spot);
        this.next.replace(slot.position, this.first.at(operation.position));
        this.first.replace(operation.position, slot.position + 1);
    }

    before(frame: mut<Frame>, source: Source, operation: OperationId): void {
        this.run(frame, source, this.first.at(operation.position));
    }
    beforeScope(frame: mut<Frame>, source: Source, scope: ScopeId): void {
        this.run(frame, source, this.outside.at(scope.position));
    }

    private run(frame: mut<Frame>, source: Source, start: uint32): void {
        let link = start;
        while (link !== 0) {
            declare(frame, source, new Id<Slot>(link - 1));
            link = this.next.at(link - 1);
        }
    }
}

// Whether the slot has a variable of its own.
function declared(source: Source, homes: Homes, slot: SlotId): boolean {
    if (!is<SlotUse>(source.slot(slot).role) || homes.caught(slot) || homes.returned(slot)) {
        return false;
    }
    return (
        !source.nested(slot) &&
        !source.lent(slot) &&
        source.named(slot) === null &&
        !source.pin(slot) &&
        homes.read(slot)
    );
}
