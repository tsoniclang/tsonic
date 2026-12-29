import { design } from "../../../design.js";
import { type StartId } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import type { OperationId } from "@core/operations/operation";
import { type mut } from "@platform/core";
import type { Block } from "../../tree/block.js";
import type { Frame } from "../frame/frame.js";
import type { Routes } from "../releases/routes.js";

export function initialClose(code: Verified, id: OperationId): StartId | null {
    design();
}

export function unopened(frame: mut<Frame>, routes: Routes): Block | null {
    design();
}
