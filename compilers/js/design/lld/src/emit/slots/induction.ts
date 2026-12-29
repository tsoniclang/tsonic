import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import { type Loop } from "@core/operations/control";
import type { OperationRow } from "@core/operations/operation";
import type { Block } from "@core/storage/block";
import { type PlaceId } from "@core/storage/place";
import type { SlotId } from "@core/storage/slot";
import type { NumericDomain } from "@names/declarations/standard";
import { type mut } from "@platform/core";
import type { Source } from "../frame/source.js";

export function scan(source: Source, block: Block, result: mut<IdList<OperationRow>>): void {
    design();
}

export function direct(source: Source, place: PlaceId, owner: SlotId): boolean {
    design();
}

export function unitAdvance(source: Source, loop: Loop, index: SlotId, domain: NumericDomain): boolean {
    design();
}
