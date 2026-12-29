import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import type { ScopeId } from "@core/storage/marks";
import { type mut } from "@platform/core";
import type { Region } from "@program/targets/control/regions";
import { type Statement } from "../../tree/statement.js";
import type { Open, Routes } from "./routes.js";
import type { Frame } from "../frame/frame.js";

export function needsCase(routes: Routes, scope: ScopeId, region: Region): boolean {
    design();
}

export function protect(frame: mut<Frame>, routes: Routes, open: Open, region: Region, body: IdList<Statement>): void {
    design();
}
