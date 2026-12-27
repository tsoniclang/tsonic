import { Id } from "../../../base/identity/id.js";
import { IdList } from "../../../base/identity/list.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { type Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Edge, wayCompleted } from "../../../core/bodies/edge.js";
import type { Verified } from "../../../core/bodies/verified.js";
import { type BlockId, Empty, FailedEnd, Possible, Replace, Shorten, Start, type StartId, Suspend } from "../../../core/bodies/ways.js";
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
        const op = is<Edge>(site) ? site.operation : is<Suspend>(site) ? site.operation :
            is<Shorten>(site) ? site.call : is<Replace>(site) ? site.write : null;
        if (op === null || !outline.within(block, op)) return;
        const position = outline.inBlock(op, block);
        if (position < this.first) this.first = position;
        if (position >= this.after) this.after = position + 1;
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
        const count = code.body.rows.scopes.count();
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
            if (!is<Possible>(answer)) continue;
            const first = code.route(answer.route).first;
            if ((first !== null && actions.suffix(first)) || flags.changes(id).count() !== 0) this.mattersHere.replace(i, 1);
            const matters = this.matters(id);
            const exits = code.exits(id);
            for (let j: uint32 = 0; j < exits.count; j += 1) {
                const exit = code.exit(code.at(exits, j));
                const at = exit.scope.position;
                const start = code.start(id);
                let region = editRow(this.rows, at);
                region.cover(outline, start);
                const site = start.site;
                if (is<Empty>(site) || (is<Edge>(site) && site.way.same(wayCompleted))) region.exits.append(id);
                include(region.cases, index, at, id, answer);
                if (matters || rowCount(region.cases) > 1 || (exit.first !== null && actions.suffix(exit.first))) {
                    this.needed.replace(at, 1);
                }
            }
        }
    }

    matters(id: StartId): boolean { return this.mattersHere.at(id.position) !== 0; }

    at(scope: ScopeId): borrow<Region | null, this> {
        if (this.needed.at(scope.position) === 0) return this.absent;
        return rowAt(this.rows, scope.position);
    }
}
