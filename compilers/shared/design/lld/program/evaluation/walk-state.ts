/** [lld]
 * Keep the dependencies reached by each nested walk and the unanswered source stack.
 * Restore all five marks together on abandonment. Give each walk a fresh pair of
 * numbers for declarations and types, including after recovery. Only Order schedules work.
 */
import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Declaration } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import { Marks } from "../templates/dependencies.js";
import { Asked, Reached } from "./private.js";
import type { Waiting } from "../search/waiting.js";

export class WalkState {
    active: PairIndex;
    followed: PairIndex;
    constants: IdList<Declaration>;
    helpers: IdList<Declaration>;
    questions: List<Asked>;

    constructor() {
        design();
    }

    walk(): uint32 {
        design();
    }

    marks(): Marks {
        design();
    }

    restore(this: mut<WalkState>, marks: Marks): void {
        design();
    }

    reached(bindings: Bindings, tasks: mut<HeaderTasks>, marks: Marks, waiting: owned<List<Waiting>>): Reached {
        design();
    }

    begin(this: mut<WalkState>): void {
        design();
    }

    followedHelpers(): IdList<Declaration> {
        design();
    }
}
