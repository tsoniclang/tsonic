import { type Start, type WaitingId } from "@core/bodies/release";
import { IdList } from "@base/identity/list";
import { ClosingBody, Raising } from "@core/bodies/ways";
import type { Verified } from "@core/bodies/verified";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { Cases, Pause, Resume, type Statement } from "../../tree/statement.js";
import type { Block } from "../../tree/block.js";
import type { Tree } from "../../tree/tree.js";

export function save(code: Verified, id: WaitingId): Pause {
    const row = code.waiting(id);
    const reason = row.reason;
    const error = is<Raising>(reason) || (is<ClosingBody>(reason) && reason.error !== null);
    return new Pause(row.protect.position, id.position, error);
}

// A shared finalizer may have several reaching contexts at an operation.
// Only the edge resuming a saved error consumes the pending value.
export class Arms {
    private rows: IdList<Statement>;
    private label: uint32 | null;

    constructor() {
        this.label = null;
        this.rows = new IdList<Statement>();
    }

    add(this: mut<Arms>, tree: mut<Tree>, code: Verified, start: Start, body: Block, resume: boolean): void {
        const waiting = start.waiting;
        if (waiting === null) {
            throw new Error("Missing waiting id for contextual edge");
        }
        const row = code.waiting(waiting);
        const label = this.label;
        if (label !== null && label !== row.protect.position) {
            throw new Error("Inconsistent waiting owners");
        }
        this.label = row.protect.position;
        this.rows.append(tree.addStatement(new Resume(waiting.position, body, resume && save(code, waiting).failure)));
    }

    finish(tree: mut<Tree>): Cases {
        const label = this.label;
        if (label === null) {
            throw new Error("Missing waiting arms");
        }
        return new Cases(label, tree.block(this.rows));
    }
}
