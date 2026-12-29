/** [lld]
 * Owns: `Pool<Family>` stores lists of identities of any row type
 * Excludes: meaning of a row
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import type { IdList } from "../../base/identity/list.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { Run } from "./run.js";

export class Pool<Family> {
    constructor() {
        design();
    }

    copy(): Pool<Family> {
        design();
    }

    copyRun<Row, Source>(this: mut<Pool<Family>>, other: Pool<Source>, run: Run<Row, Source>): Run<Row, Family> {
        design();
    }

    single<Row>(this: mut<Pool<Family>>, id: Id<Row>): Run<Row, Family> {
        design();
    }

    run<Row>(this: mut<Pool<Family>>, ids: IdList<Row>): Run<Row, Family> {
        design();
    }

    count(): uint32 {
        design();
    }

    at<Row>(run: Run<Row, Family>, position: uint32): Id<Row> {
        design();
    }
}
