import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import { ordered, Remaining } from "@verify/obligations/arrival";
import { ForkStep, type ListId, type ListRow, Lists, noReleases, OwnerStep } from "@verify/places/lists";
import type { Subject } from "@verify/state/subjects";

function plan(lists: mut<Lists>, width: uint32, varies: boolean): ListId {
    let fields = new IdList<Subject>();
    for (let i: uint32 = 0; i < width; i += 1) {
        fields.append(new Id<Subject>(i));
    }
    let rest = new Remaining(move(fields), zeros(width));
    for (let i: uint32 = 0; i < width; i += 1) {
        for (let j: uint32 = 0; j < width; j += 1) {
            if (i < j || (varies && i !== j)) {
                rest.before(i, j, new Id<Subject>(width + width * i + j));
            }
        }
    }
    return ordered(lists, move(rest));
}

export function planSize(width: uint32, varies: boolean): uint32 {
    let lists = new Lists();
    plan(lists, width, varies);
    return lists.steps();
}

function flag(ranks: Uint32Vector, index: uint32): boolean {
    if (index < 4) {
        return ranks.at(index) !== 0;
    }
    const pair = index - 4;
    return ranks.at(pair >> 2) < ranks.at(pair & 3);
}

export function arrivalTrace(a: uint32, b: uint32, c: uint32, d: uint32): uint32 {
    let ranks = zeros(4);
    ranks.replace(0, a);
    ranks.replace(1, b);
    ranks.replace(2, c);
    ranks.replace(3, d);
    let lists = new Lists();
    let pending = new IdList<ListRow>();
    pending.append(plan(lists, 4, true));
    let result: uint32 = 0;
    while (pending.count() !== 0) {
        const id = pending.pop();
        if (id.same(noReleases())) {
            continue;
        }
        const row: ListRow = lists.at(id);
        if (row.step === null || row.rest === null) {
            throw new Error("Missing action");
        }
        pending.append(row.rest);
        const step = lists.step(row.step);
        if (is<ForkStep>(step)) {
            pending.append(flag(ranks, step.flag.position) ? step.first : step.second);
        } else if (is<OwnerStep>(step)) {
            const field = step.subject.position;
            if (ranks.at(field) === 0) {
                throw new Error("Ended a vacant field");
            }
            ranks.replace(field, 0);
            result = result * 10 + field + 1;
        } else {
            throw new Error("Expected an end or selection");
        }
    }
    return result;
}
