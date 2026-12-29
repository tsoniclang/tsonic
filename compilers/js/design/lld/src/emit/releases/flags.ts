import { design } from "../../../design.js";
import type { ScopeId } from "@core/storage/marks";
import type { Tree } from "../../tree/tree.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type ActionId, type FlagId, type StartId } from "@core/bodies/release";
import type { Projection } from "@program/targets/control/releases";
import { type borrow, type mut } from "@platform/core";

export class Flags {
    readonly source: borrow<Source, source>;
    readonly projection: borrow<Projection, projection>;

    constructor(source: Source, projection: Projection) {
        design();
    }

    name(this: mut<Flags>, frame: mut<Frame>): void {
        design();
    }

    declare(frame: mut<Frame>, scope: ScopeId): void {
        design();
    }

    value(tree: mut<Tree>, flag: FlagId): ExpressionId {
        design();
    }

    apply(frame: mut<Frame>, at: StartId | ActionId): void {
        design();
    }

    save(this: mut<Flags>, frame: mut<Frame>, start: StartId): void {
        design();
    }

    restore(this: mut<Flags>, frame: mut<Frame>): void {
        design();
    }
}
