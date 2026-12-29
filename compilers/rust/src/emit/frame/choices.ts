import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { wholeSlot } from "@core/bodies/fillers";
import type { Verified } from "@core/bodies/verified";
import { Compare, Test } from "@core/operations/compute";
import { Choose } from "@core/operations/control";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { Copy, Write } from "@core/operations/transfer";
import type { Place } from "@core/storage/place";
import { Error, is, move, type borrow, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { type Branch, type Chain, chain } from "@program/reads/chain";
import { type Nesting, Site } from "@program/reads/nesting";
import type { Outline } from "@program/rows/outline";
import type { Program } from "@program/rows/program";
import { kindBoolean, kindInt8, kindUInt8, kindInt16, kindUInt16, kindUnion } from "@types/domains/domains";
import type { TypeRow } from "@types/rows/type-rows";
// The outline visits the outer choice before either arm. Only query a
// suffix when the enclosing answer left it in the default.
export class Choices {
    private readonly runs: List<Chain>;
    private readonly heads: PairIndex;
    private readonly consumed: PairIndex;

    constructor(program: Program, code: Verified, outline: Outline, placement: Nesting) {
        let runs = createList<Chain>();
        let heads = new PairIndex();
        let consumed = new PairIndex();
        for (let b: uint32 = 1; b < outline.count(); b += 1) {
            const id = new Id<OperationRow>(outline.owner(b) - 1);
            if (outline.inside(id) !== b || !code.reached(id) || !is<Choose>(code.body.row(id).operation)) {
                continue;
            }
            if (consumed.lookup(id.position, 0) !== null) {
                continue;
            }
            const run = chain(program, code, placement, id);
            if (run === null) {
                continue;
            }
            const first = run.at(0);
            if (is<Id<TypeRow>>(first.key) && !program.types.kind(code.body.place(first.value).type).same(kindUnion)) {
                continue;
            }
            heads.insert(id.position, 0, rowCount(runs));
            for (let i: uint32 = 0; i < run.count(); i += 1) {
                const arm = run.at(i);
                if (i > 0) {
                    consumed.insert(arm.choice.position, 0, 1);
                }
                prepare(code, placement, arm, consumed);
            }
            appendRow(runs, move(run));
        }
        this.heads = move(heads);
        this.runs = move(runs);
        this.consumed = move(consumed);
    }

    head(id: OperationId): uint32 | null {
        return this.heads.lookup(id.position, 0);
    }
    at(index: uint32): borrow<Chain, this> {
        return rowAt(this.runs, index);
    }
    prepared(id: OperationId): boolean {
        return this.consumed.lookup(id.position, 0) !== null;
    }
    temporary(position: uint32): boolean {
        return this.consumed.lookup(position, 1) !== null;
    }
}

// Only the exact producers granted to this test are part of the pattern.
// The first subject can have arbitrary preceding work in its scope.
function prepare(code: Verified, placement: Nesting, arm: Branch, consumed: mut<PairIndex>): void {
    const at = placement.at(new Site(arm.choice, 0));
    if (at === null || !at.here) {
        throw new Error("Expected the placed predicate");
    }
    const write = code.body.row(at.producer).operation;
    if (!is<Write>(write)) {
        throw new Error("Expected the predicate store");
    }
    const slot = wholeSlot(code.body, write.place);
    if (slot === null) {
        throw new Error("Expected a temporary predicate");
    }
    consumed.insert(at.producer.position, 0, 1);
    consumed.insert(slot.position, 1, 1);
    const test = code.body.row(arm.test).operation;
    if (!is<Compare | Test>(test)) {
        throw new Error("Expected an ordered test");
    }
    consumed.insert(arm.test.position, 0, 1);
    const result = is<Compare>(test) ? test.result : test.result;
    consumed.insert(result.position, 1, 1);
    if (is<Test>(test)) {
        return;
    }
    const uses = code.uses(arm.test);
    for (let i: uint32 = 0; i < uses.count; i += 1) {
        const use = code.use(code.at(uses, i));
        if (!is<Id<Place>>(use.subject)) {
            continue;
        }
        const input = placement.at(new Site(arm.test, use.order));
        if (input === null || !input.here) {
            continue;
        }
        const copy = code.body.row(input.producer).operation;
        if (!is<Copy>(copy)) {
            continue;
        }
        consumed.insert(input.producer.position, 0, 1);
        consumed.insert(copy.result.position, 1, 1);
    }
}

export function exhaustive(program: Program, code: Verified, run: Chain): boolean {
    const first = run.at(0);
    const type = code.body.place(first.value).type;
    if (is<Id<TypeRow>>(first.key)) {
        return program.types.memberCount(type) === run.count();
    }
    const kind = program.types.kind(type);
    if (kind.same(kindBoolean)) {
        return run.count() === 2;
    }
    if (kind.same(kindInt8) || kind.same(kindUInt8)) {
        return run.count() === 256;
    }
    return (kind.same(kindInt16) || kind.same(kindUInt16)) && run.count() === 65536;
}
