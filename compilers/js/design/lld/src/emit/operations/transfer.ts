import { design } from "../../../design.js";
import type { OperationId } from "@core/operations/operation";
import { type Transfer, Write } from "@core/operations/transfer";
import { type mut } from "@platform/core";
import type { Block } from "../../tree/block.js";
import type { Frame } from "../frame/frame.js";
import type { Homes } from "../slots/homes.js";
import type { Source } from "../frame/source.js";

export function reusesObject(source: Source, operation: Transfer): boolean {
    design();
}

export function installation(frame: mut<Frame>, source: Source, homes: Homes, operation: Write): Block {
    design();
}

export function transfer(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId, operation: Transfer): void {
    design();
}
