import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import { type EdgeWay } from "@core/bodies/edge";
import type { ScopeId } from "@core/storage/marks";
import type { OperationId } from "@core/operations/operation";
import { type borrow, type mut, type origins } from "@platform/core";
import type { Block } from "../../tree/block.js";
import { type Statement } from "../../tree/statement.js";
import { Routes } from "../releases/routes.js";
import type { Frame } from "../frame/frame.js";
import type { Projection } from "@program/targets/control/releases";
import type { Source } from "../frame/source.js";

export class Scopes {
    private readonly source: borrow<Source, source>;
    private readonly projection: borrow<Projection, projection>;
    routes: origins<Routes, source | projection>;

    constructor(source: Source, projection: Projection) {
        design();
    }

    enter(this: mut<Scopes>, frame: mut<Frame>, scope: ScopeId): void {
        design();
    }

    leave(this: mut<Scopes>, frame: mut<Frame>, body: IdList<Statement>): void {
        design();
    }

    branch(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId, way: EdgeWay): void {
        design();
    }

    before(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        design();
    }

    after(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        design();
    }

    leaving(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        design();
    }

    empty(frame: mut<Frame>, scope: ScopeId): void {
        design();
    }

    previousWork(operation: OperationId): boolean {
        design();
    }

    replace(frame: mut<Frame>, operation: OperationId, store: Block): void {
        design();
    }
}
