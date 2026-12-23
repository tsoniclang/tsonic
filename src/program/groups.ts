import type { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import type { Constant } from "../core/constant.js";
import { type BodyId, ClosureKey } from "../core/key.js";
import type { Verified } from "../core/verified.js";
import type { Reports } from "../diagnostics/reports.js";
import { type Conversion, GroupCode } from "../instances/template.js";
import { type borrow, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import { type Demands, ownerOf } from "../verify/demands.js";
import type { Effects } from "../verify/effects.js";
import { Handover } from "../verify/handover.js";
import { convert } from "../verify/retention.js";
import type { Threads } from "../verify/threads.js";
import { verify } from "../verify/verify.js";
import type { Demand } from "./demand.js";
import type { Facts, Group } from "./pending.js";
import { generic } from "./translation.js";
import { BodyEvidence } from "./sites.js";

// Verifies a function together with its arrows. All share one graph of demands, which is solved after the last group.
export class Groups {
    private readonly facts: borrow<Facts, facts>;
    private readonly effects: borrow<Effects, effects>;

    constructor(facts: Facts, effects: Effects) {
        this.facts = facts;
        this.effects = effects;
    }

    // Null after a finding or if the work is refused.
    check(input: owned<Group>, constants: Arena<Constant>, demands: mut<Demands>, threads: mut<Threads>,
        reports: mut<Reports>): GroupCode | null {
        let group = move(input);
        const demand: borrow<Demand> = this.facts.demand;
        const position = group.instance.position;
        const applied = !demand.symbolic && generic(demand.bindings, this.facts.headers, demand.at(position));
        const request = applied ? demand.requested(position) : null;
        const count = rowCount(group.bodies);
        let codes = createList<Verified>();
        for (let i = count; i > 0; i -= 1) {
            const id: BodyId = i === 1 ? group.instance : new Id<ClosureKey>(group.first + i - 2);
            const evidence = new BodyEvidence(constants, this.facts.demand, this.facts.headers, id);
            let handover = new Handover(ownerOf(id), demands, threads, request);
            const code = verify(popRow(group.bodies), this.effects, evidence, handover, reports);
            if (reports.stopped()) return null;
            if (code !== null) appendRow(codes, move(code));
        }
        return rowCount(codes) === count ? new GroupCode(move(codes)) : null;
    }

    // Declared functions that are used as values. No body builds them.
    convert(constants: Arena<Constant>, demands: mut<Demands>): void {
        // The questions about a function type do not depend on the body.
        const evidence = new BodyEvidence(constants, this.facts.demand, this.facts.headers, null);
        const conversions: borrow<List<Conversion>> = this.facts.demand.conversions;
        for (let i: uint32 = 0; i < rowCount(conversions); i += 1) {
            const row = rowAt(conversions, i);
            convert(demands, evidence, row.target, row.type, row.site);
        }
    }
}
