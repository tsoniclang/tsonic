import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Release, type ReleaseList, type ReleaseListId, type ReleaseStep } from "../../core/bodies/release.js";
import type { Verified } from "../../core/bodies/verified.js";
import { appendRow, createList, exchangeRow, type List, rowAt } from "../../platform/list.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import type { Releasing } from "./releasing.js";

// What a step does in this program.
class StepWork implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: StepWork): boolean { return this.label === other.label; }
}

const workNone = new StepWork("none");
const workSafe = new StepWork("safe");
// It can end with an error.
const workThrowing = new StepWork("throwing");

// The lists of a body without the releases that do nothing in this program. Equal lists have one number, the empty list has
// zero, and the rest of a list has a smaller number than the list.
export class Releases {
    // By step what it does, or null before that is known.
    private works: List<StepWork | null>;
    // By list of the facts the number of what remains of it.
    private numbers: Uint32Vector;
    // By number: the first step, the rest, how many steps there are, and whether one of them can throw.
    private steps: IdList<ReleaseStep>;
    private rests: Uint32Vector;
    private counts: Uint32Vector;
    private throwing: Uint32Vector;
    // The lists as a forest, each one below its rest: its place in the order from the top, and the first place after what
    // is below it.
    private places: Uint32Vector;
    private limits: Uint32Vector;

    // `kept` has one for each step whose storage the target has to give back itself.
    constructor(code: Verified, releasing: Releasing, kept: Uint32Vector) {
        this.works = createList<StepWork | null>();
        for (let position: uint32 = 0; position < code.facts.releases.count(); position += 1) appendRow<StepWork | null>(this.works, null);
        this.numbers = zeros(code.facts.lists.count());
        this.steps = new IdList<ReleaseStep>();
        this.rests = new Uint32Vector(0xffff_ffff);
        this.counts = new Uint32Vector(0xffff_ffff);
        this.throwing = new Uint32Vector(0xffff_ffff);
        this.places = new Uint32Vector(0xffff_ffff);
        this.limits = new Uint32Vector(0xffff_ffff);
        this.steps.append(new Id<ReleaseStep>(0));
        this.rests.append(0);
        this.counts.append(0);
        this.throwing.append(0);
        let known = new PairIndex();
        for (let position: uint32 = 0; position < code.facts.lists.count(); position += 1) {
            const list = code.facts.lists.at(new Id<ReleaseList>(position));
            const rest = this.of(list.rest);
            const work = this.examine(code, releasing, kept, list.step);
            const number = work.same(workNone) ? rest : this.add(known, list.step, rest, work);
            this.numbers.replace(position, number);
        }
        for (let position: uint32 = 0; position < code.facts.releases.count(); position += 1) {
            this.examine(code, releasing, kept, new Id<ReleaseStep>(position));
        }
        this.order();
    }

    // Both lists of an `Either` have their numbers before it.
    private examine(this: mut<Releases>, code: Verified, releasing: Releasing, kept: Uint32Vector, id: Id<ReleaseStep>): StepWork {
        const known = rowAt(this.works, id.position);
        if (known !== null) return known;
        const step = code.facts.releases.at(id);
        let work = workNone;
        if (is<Release>(step)) {
            const some = kept.at(id.position) !== 0 || (!step.plain && releasing.has(step.type));
            if (some) work = releasing.throws(step.type) && code.end(step.place) === null ? workThrowing : workSafe;
        } else {
            const first = this.of(step.first);
            const second = this.of(step.second);
            if (first !== 0 || second !== 0) work = this.throws(first) || this.throws(second) ? workThrowing : workSafe;
        }
        exchangeRow<StepWork | null>(this.works, id.position, work);
        return work;
    }

    private add(this: mut<Releases>, known: mut<PairIndex>, step: Id<ReleaseStep>, rest: uint32, work: StepWork): uint32 {
        const next = this.steps.count();
        const same = known.insert(step.position, rest, next);
        if (same !== null) return same;
        const count = this.counts.at(rest) + 1;
        const late = this.throwing.at(rest);
        this.steps.append(step);
        this.rests.append(rest);
        this.counts.append(count);
        this.throwing.append(work.same(workThrowing) ? 1 : late);
        return next;
    }

    private order(this: mut<Releases>): void {
        const count = this.steps.count();
        let sizes = zeros(count);
        for (let list = count; list > 1; list -= 1) {
            const size = sizes.at(list - 1) + 1;
            const rest = this.rests.at(list - 1);
            const before = sizes.at(rest);
            sizes.replace(list - 1, size);
            sizes.replace(rest, before + size);
        }
        let next = zeros(count);
        next.replace(0, 1);
        this.places.extend(count);
        this.limits.extend(count);
        for (let list: uint32 = 1; list < count; list += 1) {
            const rest = this.rests.at(list);
            const place = next.at(rest);
            const end = place + sizes.at(list);
            next.replace(rest, end);
            next.replace(list, place + 1);
            this.places.replace(list, place);
            this.limits.replace(list, end);
        }
    }

    of(list: ReleaseListId | null): uint32 { return list === null ? 0 : this.numbers.at(list.position); }

    // How many lists there are, with the empty one.
    lists(): uint32 { return this.steps.count(); }
    count(list: uint32): uint32 { return this.counts.at(list); }
    first(list: uint32): Id<ReleaseStep> { return this.steps.at(list); }
    rest(list: uint32): uint32 { return this.rests.at(list); }

    // Whether the first list is the end of the other one.
    ends(end: uint32, list: uint32): boolean {
        return end === 0 || (this.places.at(list) >= this.places.at(end) && this.places.at(list) < this.limits.at(end));
    }

    // Whether a release of the list can end with an error.
    throws(list: uint32): boolean { return this.throwing.at(list) !== 0; }
    // Whether the step does something, and whether it can end with an error.
    does(step: Id<ReleaseStep>): boolean { return !this.work(step).same(workNone); }
    fails(step: Id<ReleaseStep>): boolean { return this.work(step).same(workThrowing); }

    private work(step: Id<ReleaseStep>): StepWork {
        const work = rowAt(this.works, step.position);
        if (work === null) throw new Error("A step that no list of the body has");
        return work;
    }

    // The steps in their order.
    all(list: uint32): IdList<ReleaseStep> {
        let result = new IdList<ReleaseStep>();
        for (let at = list; at !== 0; at = this.rests.at(at)) result.append(this.steps.at(at));
        return move(result);
    }
}
