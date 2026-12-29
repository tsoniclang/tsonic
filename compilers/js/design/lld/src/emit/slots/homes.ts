import { design } from "../../../design.js";
import { ExactBuilds } from "./arrays.js";
import type { Body } from "@core/bodies/body";
import type { OperationId } from "@core/operations/operation";
import { type PlaceId } from "@core/storage/place";
import { type SlotId } from "@core/storage/slot";
import { type ImplicitlyCopyable, type uint32 } from "@platform/core";
import type { Projection } from "@program/targets/control/releases";
import { type Levels, Spot } from "./levels.js";
import type { Outline } from "@program/rows/outline";
import type { Source } from "../frame/source.js";

export class Home implements ImplicitlyCopyable {
    readonly spot: Spot;
    readonly starts: boolean;
    readonly constant: boolean;

    constructor(spot: Spot, starts: boolean, constant: boolean) {
        design();
    }
}

export class Homes {
    readonly arrays: ExactBuilds;

    constructor(source: Source, projection: Projection, levels: Levels, outline: Outline) {
        design();
    }

    receiver(slot: SlotId): SlotId {
        design();
    }

    placedValue(slot: SlotId): boolean {
        design();
    }

    done(id: OperationId): boolean {
        design();
    }

    reordered(end: OperationId): boolean {
        design();
    }
    fieldAt(end: OperationId, index: uint32): uint32 {
        design();
    }
    literalObject(rows: Body, id: OperationId): SlotId | null {
        design();
    }
    literal(id: OperationId): boolean {
        design();
    }

    read(slot: SlotId): boolean {
        design();
    }

    returned(slot: SlotId): boolean {
        design();
    }

    caught(slot: SlotId): boolean {
        design();
    }

    written(slot: SlotId): boolean {
        design();
    }

    counter(source: Source, place: PlaceId): boolean {
        design();
    }

    at(slot: SlotId): Home | null {
        design();
    }
}
