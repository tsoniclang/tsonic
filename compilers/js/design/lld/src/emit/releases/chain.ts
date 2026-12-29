import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import { type ActionId } from "@core/bodies/release";
import { type ImplicitlyCopyable, type mut } from "@platform/core";
import { type Statement } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import type { Routes } from "./routes.js";

export function common(routes: Routes, first: ActionId | null, after: ActionId | null): ActionId | null {
    design();
}

export class Chain implements ImplicitlyCopyable {
    constructor(frame: mut<Frame>, rows: mut<IdList<Statement>>) {
        design();
    }

    guard(frame: mut<Frame>, routes: Routes, id: ActionId, work: Statement): Statement {
        design();
    }

    finish(frame: mut<Frame>): Statement {
        design();
    }
}
