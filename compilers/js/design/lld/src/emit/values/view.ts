import { design } from "../../../design.js";
import type { DeliveryId } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { mut } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { Stored } from "../frame/address.js";
import type { Source } from "../frame/source.js";

export function viewed(tree: mut<Tree>, view: ExpressionId): ExpressionId {
    design();
}

/** [lld] Supply the viewed value or its location inside this view according to the slot signature. */
export function receiver(tree: mut<Tree>, view: ExpressionId, location: boolean): Stored {
    design();
}

export function viewName(program: Program, id: DeliveryId): string {
    design();
}

/** [lld] Return the evaluated receiver for a direct interface. Otherwise install the selected table alongside the receiver and any supplied key. */
export function buildView(frame: mut<Frame>, source: Source, id: DeliveryId, value: Stored): ExpressionId {
    design();
}
