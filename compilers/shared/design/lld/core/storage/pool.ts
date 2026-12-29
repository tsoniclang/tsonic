/** [lld]
 * Owns: `Pool` stores lists of identities of any row type
 * Excludes: meaning of a row
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import type { IdList } from "../../base/identity/list.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { Run } from "./run.js";

export class Pool {
    constructor() {
        design();
    }

    copy(): Pool {
        design();
    }

    copyRun<Row>(this: mut<Pool>, other: Pool, run: Run<Row>): Run<Row> {
        design();
    }

    single<Row>(this: mut<Pool>, id: Id<Row>): Run<Row> {
        design();
    }

    run<Row>(this: mut<Pool>, ids: IdList<Row>): Run<Row> {
        design();
    }

    count(): uint32 {
        design();
    }

    at<Row>(run: Run<Row>, position: uint32): Id<Row> {
        design();
    }
}
