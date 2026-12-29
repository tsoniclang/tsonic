import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { issueLOOP02 } from "../../diagnostics/codes.js";
import { chargeFlow } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { sameFact } from "../../flow/facts.js";
import type { RegionId } from "../../flow/regions.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { Tested, type TypedExpression } from "../rows/expressions.js";

// What a call does to the fact of a place.
class Influence implements ImplicitlyCopyable {
    private readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Influence): boolean {
        return this.label === other.label;
    }
    exceeds(other: Influence): boolean {
        return !this.same(other) && (this.label === "whole" || other.label === "none");
    }
}

export type { Influence };
export const influenceNone = new Influence("none");
// The place keeps its arm.
export const influenceInside = new Influence("inside");
export const influenceWhole = new Influence("whole");

// One input of a call, over all applicable candidates.
export class Reach implements ImplicitlyCopyable {
    readonly type: TypeId | null;
    // The place whose fact gives the type.
    readonly place: RegionId | null;
    readonly least: Influence;
    readonly most: Influence;

    constructor(type: TypeId | null, place: RegionId | null, least: Influence, most: Influence) {
        this.type = type;
        this.place = place;
        this.least = least;
        this.most = most;
    }

    varies(): boolean {
        return !this.least.same(this.most);
    }
}

// What one run says about a choice.
export class Outcome {
    private readonly selected: DeclarationId;
    // The projected signature of a requirement, because two bounds can share a declaration.
    private readonly signature: TypeId | null;
    readonly inputs: List<Reach>;
    // Whether a candidate returns, and whether one does not.
    readonly returns: boolean;
    readonly stops: boolean;

    constructor(
        selected: DeclarationId,
        signature: TypeId | null,
        inputs: owned<List<Reach>>,
        returns: boolean,
        stops: boolean,
    ) {
        this.selected = selected;
        this.signature = signature;
        this.inputs = move(inputs);
        this.returns = returns;
        this.stops = stops;
    }

    selects(other: Outcome): boolean {
        const left = this.signature;
        const right = other.signature;
        if (left === null || right === null) {
            return left === null && right === null && this.selected.same(other.selected);
        }
        return this.selected.same(other.selected) && left.same(right);
    }

    change(input: uint32, low: boolean): Influence {
        const reach = rowAt(this.inputs, input);
        return low ? reach.most : reach.least;
    }

    ends(low: boolean): boolean {
        return low ? !this.returns : this.stops;
    }

    varies(): boolean {
        if (this.returns && this.stops) {
            return true;
        }
        for (let i: uint32 = 0; i < rowCount(this.inputs); i += 1) {
            if (rowAt(this.inputs, i).varies()) {
                return true;
            }
        }
        return false;
    }
}

class Choice {
    readonly node: NodeId;
    readonly site: Span;
    // The innermost loop around the call.
    readonly loop: NodeId;
    // Under the high bound, and in the present run.
    high: Outcome | null;
    now: Outcome | null;
    settled: boolean;
    cause: uint32 | null;
    test: Span | null;

    constructor(node: NodeId, site: Span, loop: NodeId) {
        this.node = node;
        this.site = site;
        this.loop = loop;
        this.high = null;
        this.now = null;
        this.settled = false;
        this.cause = null;
        this.test = null;
    }

    // The low bound takes the candidates of both runs.
    change(input: uint32, low: boolean): Influence {
        const high: borrow<Outcome | null> = this.high;
        const now: borrow<Outcome | null> = this.now;
        if (high === null && now === null) {
            throw new Error("Missing outcome of a choice");
        }
        if (high === null) {
            return now === null ? influenceNone : now.change(input, low);
        }
        if (now === null) {
            return high.change(input, low);
        }
        const first = high.change(input, low);
        const second = now.change(input, low);
        return low && second.exceeds(first) ? second : first;
    }

    ends(low: boolean): boolean {
        const high: borrow<Outcome | null> = this.high;
        const now: borrow<Outcome | null> = this.now;
        if (high !== null && (!low || now === null)) {
            return high.ends(low);
        }
        if (now === null) {
            throw new Error("Missing outcome of a choice");
        }
        return now.ends(low) && (high === null || high.ends(low));
    }

    same(): boolean {
        const high: borrow<Outcome | null> = this.high;
        const now: borrow<Outcome | null> = this.now;
        if (high === null || now === null) {
            return high === null && now === null;
        }
        return high.selects(now);
    }

    // The place of the first input whose type is another one than under the high bound.
    place(): RegionId | null {
        const high: borrow<Outcome | null> = this.high;
        const now: borrow<Outcome | null> = this.now;
        if (high === null || now === null) {
            return null;
        }
        for (let i: uint32 = 0; i < rowCount(high.inputs); i += 1) {
            const before = rowAt(high.inputs, i);
            if (before.place !== null && !sameFact<TypeRow>(before.type, rowAt(now.inputs, i).type)) {
                return before.place;
            }
        }
        return null;
    }
}

class Stage implements ImplicitlyCopyable {
    private readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Stage): boolean {
        return this.label === other.label;
    }
}

const stagePlain = new Stage("plain");
const stageHigh = new Stage("high");
const stageLow = new Stage("low");
const stageCause = new Stage("cause");
const stageLast = new Stage("last");

// The choices between overloads inside the outermost open loop of one body.
export class Choices {
    private loops: IdList<Node>;
    private stage: Stage;
    // Whether an ordinary round has met a choice that varies.
    private varied: boolean;
    private rows: List<Choice>;
    private positions: PairIndex;
    // The open choices in source order. While a cause is looked for, the first `lowered` have the low bound.
    private open: Uint32Vector;
    private lowered: uint32;
    private member: uint32;

    constructor() {
        this.loops = new IdList<Node>();
        this.stage = stagePlain;
        this.varied = false;
        this.rows = createList<Choice>();
        this.positions = new PairIndex();
        this.open = new Uint32Vector(0xffff_ffff);
        this.lowered = 0;
        this.member = 0;
    }

    // True for an outermost loop.
    enter(this: mut<Choices>, loop: NodeId): boolean {
        this.loops.append(loop);
        return this.loops.count() === 1;
    }

    leave(this: mut<Choices>): void {
        this.loops.pop();
    }

    active(): boolean {
        return this.loops.count() !== 0;
    }
    bounded(): boolean {
        return !this.stage.same(stagePlain) && !this.stage.same(stageLast);
    }

    // Every round of the outermost loop starts without outcomes of its own.
    restart(this: mut<Choices>): void {
        if (!this.bounded() || this.loops.count() !== 1) {
            return;
        }
        for (let i: uint32 = 0; i < rowCount(this.rows); i += 1) {
            let choice = editRow(this.rows, i);
            if (this.stage.same(stageHigh)) {
                choice.high = null;
            }
            choice.now = null;
        }
    }

    note(this: mut<Choices>, node: NodeId, site: Span, outcome: owned<Outcome>): void {
        if (!this.bounded()) {
            this.varied = this.varied || outcome.varies();
            return;
        }
        const next = rowCount(this.rows);
        const known = this.positions.insert(node.position, 0, next);
        if (known === null) {
            appendRow(this.rows, new Choice(node, site, this.loops.at(this.loops.count() - 1)));
        }
        let choice = editRow(this.rows, known ?? next);
        if (this.stage.same(stageHigh)) {
            choice.high = move(outcome);
        } else {
            choice.now = move(outcome);
        }
    }

    // The position of an open choice whose effect depends on the run.
    find(node: NodeId): uint32 | null {
        if (!this.bounded()) {
            return null;
        }
        const position = this.positions.lookup(node.position, 0);
        return position === null || rowAt(this.rows, position).settled ? null : position;
    }

    private low(position: uint32): boolean {
        if (!this.stage.same(stageCause)) {
            return this.stage.same(stageLow);
        }
        for (let i: uint32 = 0; i < this.lowered; i += 1) {
            if (this.open.at(i) === position) {
                return true;
            }
        }
        return false;
    }

    change(position: uint32, input: uint32): Influence {
        return rowAt(this.rows, position).change(input, this.low(position));
    }
    // Whether the path ends at the call.
    ends(position: uint32): boolean {
        return rowAt(this.rows, position).ends(this.low(position));
    }

    // Settles what both bounds agree on. True if that was something.
    private settle(this: mut<Choices>): boolean {
        let some = false;
        this.open.clear();
        for (let i: uint32 = 0; i < rowCount(this.rows); i += 1) {
            let choice = editRow(this.rows, i);
            if (choice.settled) {
                continue;
            }
            if (choice.same()) {
                choice.settled = true;
                some = true;
            } else {
                this.insert(i);
            }
        }
        return some;
    }

    private insert(this: mut<Choices>, position: uint32): void {
        const node = rowAt(this.rows, position).node.position;
        this.open.append(position);
        let at = this.open.count() - 1;
        while (at > 0 && rowAt(this.rows, this.open.at(at - 1)).node.position > node) {
            const later = this.open.at(at - 1);
            this.open.replace(at, later);
            at -= 1;
        }
        this.open.replace(at, position);
    }

    // The last test of the place before the loop.
    private tested(syntax: Syntax, rows: TypedRows, member: uint32): Span | null {
        const choice: borrow<Choice> = rowAt(this.rows, member);
        const place = choice.place();
        if (place === null) {
            return null;
        }
        let found: Span | null = null;
        for (let i: uint32 = 0; i < rows.expressions.count(); i += 1) {
            const row = rows.expressions.at(new Id<TypedExpression>(i));
            const form = row.meaning;
            if (!is<Tested>(form) || row.node.position >= choice.loop.position) {
                continue;
            }
            const subject = rows.places.stable(form.subject);
            if (subject !== null && subject.same(place)) {
                found = syntax.span(rows.expressions.at(form.subject).node);
            }
        }
        return found;
    }

    // True if another run is needed. The member changes with the last choice that got the low bound.
    private explain(this: mut<Choices>, syntax: Syntax, rows: TypedRows): boolean {
        if (rowAt(this.rows, this.member).same()) {
            if (this.lowered === this.open.count()) {
                throw new Error("Missing selection dependency");
            }
            this.lowered += 1;
            return true;
        }
        const cause = this.open.at(this.lowered - 1);
        const test = this.tested(syntax, rows, this.member);
        let choice = editRow(this.rows, this.member);
        choice.cause = cause;
        choice.test = test;
        this.member = cause;
        this.lowered = 1;
        return rowAt(this.rows, cause).cause === null;
    }

    // After a stable round. True if the loop has to be checked again.
    advance(this: mut<Choices>, syntax: Syntax, rows: TypedRows, loop: NodeId, reports: mut<Reports>): boolean {
        if (!reports.admitWork(chargeFlow, rowCount(this.rows) + 1, syntax.span(loop))) {
            return false;
        }
        const stage = this.stage;
        if (stage.same(stagePlain)) {
            if (!this.varied) {
                return false;
            }
            this.stage = stageHigh;
            return true;
        }
        if (stage.same(stageHigh)) {
            this.stage = stageLow;
        } else if (stage.same(stageLow)) {
            const some = this.settle();
            if (this.open.count() === 0) {
                this.stage = stageLast;
            } else if (some) {
                this.stage = stageHigh;
            } else {
                this.stage = stageCause;
                this.member = this.open.at(0);
                this.lowered = 1;
            }
        } else if (stage.same(stageCause)) {
            if (!this.explain(syntax, rows)) {
                this.stage = stageLast;
            }
        } else {
            this.report(reports);
            return false;
        }
        return true;
    }

    private report(this: mut<Choices>, reports: mut<Reports>): void {
        if (this.open.count() === 0) {
            return;
        }
        const first = this.member;
        let position = first;
        while (true) {
            const choice: borrow<Choice> = rowAt(this.rows, position);
            const cause = choice.cause;
            if (cause === null) {
                throw new Error("Broken selection cycle");
            }
            let related = createList<Span>();
            const test = choice.test;
            if (test !== null) {
                appendRow(related, test);
            }
            const finding = Finding.traced(issueLOOP02, choice.site, rowAt(this.rows, cause).site, move(related));
            if (!reports.report(move(finding)) || cause === first) {
                return;
            }
            position = cause;
        }
    }

    // The loop is done.
    reset(this: mut<Choices>): void {
        this.stage = stagePlain;
        this.varied = false;
        this.rows = createList<Choice>();
        this.positions = new PairIndex();
        this.open.clear();
    }
}
