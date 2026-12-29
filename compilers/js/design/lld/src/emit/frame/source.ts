import { design } from "../../../design.js";
import { type LoopGuard } from "@program/reads/guard";
import type { TypeId } from "@types/rows/type-rows";
import type { OperationId } from "@core/operations/operation";
import { type Place, type PlaceId } from "@core/storage/place";
import type { Slot, SlotId } from "@core/storage/slot";
import type { Verified } from "@core/bodies/verified";
import type { Program } from "@program/rows/program";
import type { BodyForm } from "@core/bodies/function";
import { type borrow, type uint32 } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import { rootType } from "../../layout/model/place.js";
import { FaultSite } from "./frame.js";

export class Source {
    ends(type: TypeId, place: PlaceId | SlotId): boolean {
        design();
    }

    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;
    readonly code: borrow<Verified, code>;
    readonly body: uint32;
    readonly form: BodyForm;

    caseCount(choice: OperationId): uint32 {
        design();
    }

    constructor(program: Program, layout: Layout, code: Verified, body: uint32, form: BodyForm) {
        design();
    }

    original(copy: OperationId): PlaceId | null {
        design();
    }

    header(id: OperationId): LoopGuard | null {
        design();
    }

    implicit(slot: SlotId): boolean {
        design();
    }

    expanded(place: PlaceId): boolean {
        design();
    }

    iterator(place: PlaceId): boolean {
        design();
    }

    slot(id: SlotId): Slot {
        design();
    }
    name(id: SlotId): string | null {
        design();
    }
    place(id: PlaceId): Place {
        design();
    }

    nested(id: SlotId): boolean {
        design();
    }

    reducedBySum(id: SlotId): boolean {
        design();
    }

    spared(id: OperationId): boolean {
        design();
    }

    lent(id: SlotId): boolean {
        design();
    }
    named(id: SlotId): PlaceId | null {
        design();
    }
    pin(id: SlotId): boolean {
        design();
    }
    boxed(id: SlotId): boolean {
        design();
    }

    addressed(id: SlotId): boolean {
        design();
    }

    returnsKey(): boolean {
        design();
    }

    rootType(place: Place): TypeId {
        design();
    }
}

export function faultSite(source: Source, id: OperationId, operation: string): FaultSite {
    design();
}
