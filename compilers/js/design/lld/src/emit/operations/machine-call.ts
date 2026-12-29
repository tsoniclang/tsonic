import { design } from "../../../design.js";
import type { Call } from "@core/operations/call";
import type { OperationId } from "@core/operations/operation";
import { type mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import { type Source } from "../frame/source.js";
import type { Homes } from "../slots/homes.js";

export function emitMachine(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId, call: Call): void {
    design();
}
