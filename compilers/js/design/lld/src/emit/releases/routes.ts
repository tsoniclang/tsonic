import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import { type ActionId, type StartId, type WaitingId } from "@core/bodies/release";
import type { OperationId } from "@core/operations/operation";
import type { ScopeId } from "@core/storage/marks";
import { type borrow, type ImplicitlyCopyable, type mut, type origins } from "@platform/core";
import { type List } from "@platform/list";
import type { Projection } from "@program/targets/control/releases";
import { Binding } from "../../tree/binding.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Flags } from "./flags.js";

export class Open implements ImplicitlyCopyable {
    readonly scope: ScopeId;
    readonly state: Id<Binding> | null;

    constructor(scope: ScopeId, state: Id<Binding> | null) {
        design();
    }
}

export class Routes {
    private readonly source: borrow<Source, source>;
    flags: origins<Flags, source | projection>;
    open: List<Open>;

    constructor(source: Source, projection: Projection) {
        design();
    }

    failure(id: ActionId): StartId {
        design();
    }

    begin(this: mut<Routes>, frame: mut<Frame>, protect: OperationId): void {
        design();
    }

    name(waiting: WaitingId | null): Id<Binding> | null {
        design();
    }

    prepareCatch(this: mut<Routes>, frame: mut<Frame>): void {
        design();
    }

    pass(frame: mut<Frame>, error: Id<Binding>): void {
        design();
    }

    select(frame: mut<Frame>, start: StartId): void {
        design();
    }
}
