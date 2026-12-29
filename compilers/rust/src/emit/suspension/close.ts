import type { Source } from "../frame/source.js";
import type { borrow } from "@platform/core";
import type { Outcome } from "@program/targets/control/events";
import { rowAt, rowCount } from "@platform/list";
import { is, type uint32 } from "@platform/core";
import { Path } from "@program/targets/control/events";
import { Offer } from "../../tree/statement.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { depart } from "../statements/exits.js";

import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Suspension, Resumption } from "@program/targets/control/events";

export function closeUnopened(frame: mut<Frame>, page: Source, initial: Suspension): void {
    for (let i: uint32 = 0; i < rowCount(initial.cases); i += 1) {
        const active = rowAt(initial.cases, i);
        if (active.context === frame.context) {
            frame.begin();
            closePaused(frame, page, initial, active);
            const closed = frame.end();
            frame.statement(new Offer(null, 0, closed));
            return;
        }
    }
}

export function closePaused(frame: mut<Frame>, page: Source, wait: Suspension, active: Resumption): void {
    const event = eventAt(page.body, wait.pending);
    const outcome: borrow<Outcome | null> = outcomesAt(event, active.context).closed;
    if (is<Path>(outcome)) {
        const previous = frame.outstanding;
        frame.outstanding = active.outstanding;
        depart(frame, page, outcome.transfer);
        frame.outstanding = previous;
    }
}
