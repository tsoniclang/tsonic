import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Declaration } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { createList, type List, popRow, rowCount } from "../../platform/list.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import { Found, Marks } from "../templates/dependencies.js";
import { Asked, groupOnlyCalls, Reached, requestsIn } from "./private.js";
import type { Waiting } from "../search/waiting.js";

export class WalkState {
    // The position on the path after a source that is being checked, or a value that is being asked for.
    active: PairIndex;
    // What this walk has seen: declarations at its number, types at the number after it. Each request walks through
    // its own code.
    followed: PairIndex;
    private walks: Uint32Vector;
    private serial: uint32;
    constants: IdList<Declaration>;
    helpers: IdList<Declaration>;
    questions: List<Asked>;

    constructor() {
        this.active = new PairIndex();
        this.followed = new PairIndex();
        this.walks = new Uint32Vector(0xffff_ffff);
        this.serial = 0;
        this.constants = new IdList<Declaration>();
        this.helpers = new IdList<Declaration>();
        this.questions = createList<Asked>();
    }

    walk(): uint32 {
        const count = this.walks.count();
        return count === 0 ? 0 : this.walks.at(count - 1);
    }

    marks(): Marks {
        return new Marks(
            this.active.count(),
            this.followed.count(),
            new Found(this.constants.count(), this.helpers.count()),
            this.walks.count(),
            rowCount(this.questions),
        );
    }

    restore(this: mut<WalkState>, marks: Marks): void {
        while (this.active.count() > marks.active) {
            this.active.pop();
        }
        while (this.followed.count() > marks.followed) {
            this.followed.pop();
        }
        this.constants.truncate(marks.found.constants);
        this.helpers.truncate(marks.found.helpers);
        this.walks.truncate(marks.walks);
        while (rowCount(this.questions) > marks.sources) {
            popRow(this.questions);
        }
    }

    reached(bindings: Bindings, tasks: mut<HeaderTasks>, marks: Marks, waiting: owned<List<Waiting>>): Reached {
        let constants = new IdList<Declaration>();
        for (let i = marks.found.constants; i < this.constants.count(); i += 1) {
            constants.append(this.constants.at(i));
        }
        let helpers = new IdList<Declaration>();
        for (let i = marks.found.helpers; i < this.helpers.count(); i += 1) {
            helpers.append(this.helpers.at(i));
        }
        const headers = tasks.view();
        const applied = requestsIn(bindings, headers, helpers);
        return new Reached(move(constants), move(helpers), applied, move(waiting), groupOnlyCalls);
    }

    begin(this: mut<WalkState>): void {
        this.serial += 2;
        this.walks.append(this.serial);
    }

    // The functions that were followed since the last failure.
    followedHelpers(): IdList<Declaration> {
        let result = new IdList<Declaration>();
        for (let i: uint32 = 0; i < this.helpers.count(); i += 1) {
            result.append(this.helpers.at(i));
        }
        return move(result);
    }
}
