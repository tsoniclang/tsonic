import { design } from "../../../design.js";
import { type Call } from "@core/operations/call";
import type { OperationId } from "@core/operations/operation";
import { type mut } from "@platform/core";
import type { Growth } from "./growth.js";
import type { Frame } from "../frame/frame.js";
import type { Homes } from "../slots/homes.js";
import type { Source } from "../frame/source.js";

export function reusesInput(source: Source, id: OperationId, operation: Call): boolean {
    design();
}

export function call(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId, growth: Growth): void {
    design();
}
