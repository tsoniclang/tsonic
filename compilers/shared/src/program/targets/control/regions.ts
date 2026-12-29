import { Id } from "../../../base/identity/id.js";
import { IdList } from "../../../base/identity/list.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { type Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Edge, wayCompleted } from "../../../core/bodies/edge.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { BlockId } from "../../../core/bodies/ways.js";
import {
    Empty,
    FailedEnd,
    Possible,
    Replace,
    Shorten,
    Start,
    type StartId,
    Suspend,
} from "../../../core/bodies/release.js";
import type { Block } from "../../../core/storage/block.js";
import type { ScopeId, ScopeMark } from "../../../core/storage/marks.js";
import { type borrow, is, type mut, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../../platform/list.js";
import { Outline } from "../../rows/outline.js";
import { type Case, include } from "./cases.js";
import type { Actions } from "./exits.js";
import type { Flags } from "./flags.js";

// Cases are indexed by the original answer, not by the set of storage ends.
export class Region {
    readonly block: BlockId;
    first: uint32;
    after: uint32;
    exits: IdList<Start>;
    cases: List<Case>;

    constructor(block: BlockId, count: uint32) {
        this.block = block;
        this.first = count;
        this.after = 0;
        this.exits = new IdList<Start>();
        this.cases = createList<Case>();
    }

    // Include the direct operation enclosing a nested exit. A failure
    // of shared end work can originate at different instructions.
    cover(this: mut<Region>, outline: Outline, start: Start): void {
        const site = start.site;
        const block = this.block.position;
        if (is<FailedEnd>(site)) {
            this.first = 0;
            this.after = outline.size(block);
            return;
        }
        const op = is<Edge>(site)
            ? site.operation
            : is<Suspend>(site)
              ? site.operation
              : is<Shorten>(site)
                ? site.call
                : is<Replace>(site)
                  ? site.write
                  : null;
        if (op === null || !outline.within(block, op)) {
            return;
        }
        const position = outline.inBlock(op, block);
        if (position < this.first) {
            this.first = position;
        }
        if (position >= this.after) {
            this.after = position + 1;
        }
    }
}

export class Regions {
    private readonly absent: null;
    private rows: List<Region>;
    private needed: Uint32Vector;
    private mattersHere: Uint32Vector;

    constructor(code: Verified, actions: Actions, flags: Flags) {
        this.absent = null;
        this.rows = createList<Region>();
        const outline = new Outline(code.body);
        const count = code.body.scopeCount();
        this.needed = zeros(count);
        this.mattersHere = zeros(code.facts.starts.count());
        for (let i: uint32 = 0; i < count; i += 1) {
            const block = outline.scope(new Id<ScopeMark>(i));
            appendRow(this.rows, new Region(new Id<Block>(block), outline.size(block)));
        }
        let index = new PairIndex();
        for (let i: uint32 = 0; i < code.facts.starts.count(); i += 1) {
            const id = new Id<Start>(i);
            const answer = code.answer(id);
            if (!is<Possible>(answer)) {
                continue;
            }
            const first = code.route(answer.route).first;
            if ((first !== null && actions.suffix(first)) || flags.changes(id).count() !== 0) {
                this.mattersHere.replace(i, 1);
            }
            this.record(code, outline, index, id, actions);
        }
    }

    private record(
        this: mut<Regions>,
        code: Verified,
        outline: Outline,
        index: mut<PairIndex>,
        id: StartId,
        actions: Actions,
    ): void {
        const start = code.start(id);
        const site = start.site;
        const exits = code.exits(id);
        let local: ScopeId | null = null;
        if (is<FailedEnd>(site)) {
            local = code.action(site.action).scope;
        }
        if (is<Empty>(site)) {
            local = outline.scopeOf(site.block.position);
        }
        for (let j: uint32 = 0; j < exits.count; j += 1) {
            const exit = code.exit(code.at(exits, j));
            if (local !== null && local.same(exit.scope)) {
                local = null;
            }
            const first = exit.first;
            if (first !== null && actions.suffix(first)) {
                this.needed.replace(exit.scope.position, 1);
            }
            this.add(code, outline, index, id, exit.scope);
        }
        // A failed end can already be outside the last crossed interval.
        // Its own scope still needs the case that delivers the new error.
        if (local !== null) {
            this.add(code, outline, index, id, local);
        }
    }

    private add(
        this: mut<Regions>,
        code: Verified,
        outline: Outline,
        index: mut<PairIndex>,
        id: StartId,
        scope: ScopeId,
    ): void {
        const answer = code.answer(id);
        if (!is<Possible>(answer)) {
            return;
        }
        const start = code.start(id);
        const site = start.site;
        const at = scope.position;
        const matters = this.matters(id);
        let region = editRow(this.rows, at);
        region.cover(outline, start);
        if (is<Empty>(site) || (is<Edge>(site) && site.way.same(wayCompleted))) {
            region.exits.append(id);
        }
        include(region.cases, index, at, id, answer);
        if (matters || is<FailedEnd>(site) || rowCount(region.cases) > 1) {
            this.needed.replace(at, 1);
        }
    }

    matters(id: StartId): boolean {
        return this.mattersHere.at(id.position) !== 0;
    }

    at(scope: ScopeId): borrow<Region | null, this> {
        if (this.needed.at(scope.position) === 0) {
            return this.absent;
        }
        return rowAt(this.rows, scope.position);
    }
}
