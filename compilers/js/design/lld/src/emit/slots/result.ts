import { design } from "../../../design.js";
import type { SlotId } from "@core/storage/slot";
import type { mut } from "@platform/core";
import { type ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Homes } from "./homes.js";
import { Stored } from "../values/place.js";
import type { Source } from "../frame/source.js";

export function keyName(name: string | null): string | null {
    design();
}

export function boxed(frame: mut<Frame>, name: string | null, value: ExpressionId): ExpressionId {
    design();
}

export function hold(frame: mut<Frame>, source: Source, slot: SlotId, value: ExpressionId): void {
    design();
}

export function variable(frame: mut<Frame>, name: string | null, value: ExpressionId | null): ExpressionId {
    design();
}

export function declare(frame: mut<Frame>, source: Source, slot: SlotId): void {
    design();
}

export function assign(frame: mut<Frame>, target: ExpressionId, value: ExpressionId): void {
    design();
}

export function give(frame: mut<Frame>, source: Source, homes: Homes, part: SlotId, value: Stored): void {
    design();
}
