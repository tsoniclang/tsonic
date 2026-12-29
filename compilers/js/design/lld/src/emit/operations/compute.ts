import { design } from "../../../design.js";
import { type Compute } from "@core/operations/compute";
import type { OperationId } from "@core/operations/operation";
import { type mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Homes } from "../slots/homes.js";
import { type Source } from "../frame/source.js";

export function compute(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId, operation: Compute): void {
    design();
}
