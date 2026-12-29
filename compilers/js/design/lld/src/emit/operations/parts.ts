import { design } from "../../../design.js";
import type { Parts } from "@core/operations/parts";
import type { OperationId } from "@core/operations/operation";
import { type mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Homes } from "../slots/homes.js";
import { type Source } from "../frame/source.js";

export function takeApart(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId, operation: Parts): void {
    design();
}
