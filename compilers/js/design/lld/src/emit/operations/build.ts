import { design } from "../../../design.js";
import { type Build } from "@core/operations/build";
import type { OperationId } from "@core/operations/operation";
import { type mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Homes } from "../slots/homes.js";
import type { Source } from "../frame/source.js";

export function reusesValue(source: Source, id: OperationId, operation: Build): boolean {
    design();
}

export function build(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId, operation: Build): void {
    design();
}
