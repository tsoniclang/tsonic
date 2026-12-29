import { design } from "../../../design.js";
import type { ClosureBuild } from "@core/operations/build";
import { type PlaceId } from "@core/storage/place";
import { type SlotId } from "@core/storage/slot";
import type { TypeId } from "@types/rows/type-rows";
import { type List } from "@platform/list";
import { type ImplicitlyCopyable, type mut } from "@platform/core";
import { type ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Homes } from "../slots/homes.js";
import { Stored } from "../values/place.js";
import type { Source } from "../frame/source.js";

export function lasting(source: Source, homes: Homes, id: PlaceId): boolean {
    design();
}

export function keepPlace(frame: mut<Frame>, slot: SlotId, loan: Stored, whole: boolean): void {
    design();
}

class Captured implements ImplicitlyCopyable {
    readonly slot: SlotId;
    readonly home: ExpressionId;
    readonly key: ExpressionId | null;
    readonly box: ExpressionId | null;
    readonly released: boolean;

    constructor(slot: SlotId, stored: Stored, box: ExpressionId | null, released: boolean) {
        design();
    }
}

export type { Captured };

export function captured(
    frame: mut<Frame>,
    source: Source,
    inside: Source,
    homes: Homes,
    operation: ClosureBuild,
): List<Captured> {
    design();
}

export function install(frame: mut<Frame>, captures: List<Captured>): void {
    design();
}

export class CaptureEnd implements ImplicitlyCopyable {
    readonly pending: ExpressionId | null;
    readonly action: ExpressionId;
    readonly grouped: boolean;

    constructor(pending: ExpressionId | null, action: ExpressionId, grouped: boolean) {
        design();
    }

    enter(frame: mut<Frame>): void {
        design();
    }

    attach(frame: mut<Frame>, closure: ExpressionId): void {
        design();
    }
}

export function captureEnd(
    frame: mut<Frame>,
    inside: Source,
    captures: List<Captured>,
    type: TypeId,
): CaptureEnd | null {
    design();
}
