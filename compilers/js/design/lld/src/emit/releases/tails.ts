import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import { type ActionId, type StartId } from "@core/bodies/release";
import type { ScopeId } from "@core/storage/marks";
import { type Reason } from "@core/bodies/ways";
import type { Projection } from "@program/targets/control/releases";
import { type ImplicitlyCopyable, type mut } from "@platform/core";
import type { Block } from "../../tree/block.js";
import { type Statement } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Routes } from "./routes.js";

export function crossed(frame: mut<Frame>, routes: Routes, start: StartId, scope: ScopeId): IdList<Statement> {
    design();
}

export class Installation implements ImplicitlyCopyable {
    readonly store: Block;
    readonly failed: boolean;

    constructor(store: Block, failed: boolean) {
        design();
    }
}

export function material(source: Source, projection: Projection, id: ActionId): boolean {
    design();
}

export function actions(
    frame: mut<Frame>,
    routes: Routes,
    first: ActionId | null,
    after: ActionId | null,
    context: Reason | Installation,
): IdList<Statement> {
    design();
}
