import { PairIndex } from "../../base/identity/pair-index.js";
import { kindCallable, kindInterface, kindUnion } from "../../types/domains/domains.js";
import {
    ArgumentPart,
    CapturePart,
    DeliveryPart,
    FieldPart,
    ImplementationPart,
    optionalPayload,
} from "../types/type-contents.js";
import { ownedPart } from "./selection/ends.js";
import { arm } from "./unions.js";
import { Id } from "../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Error, is, move, type borrow, type mut, type uint32 } from "../../platform/core.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";
import type { Facts } from "./selection/facts.js";

// The writer adds physical work. Only the published ownership edges
// propagate that work. No writer mark can affect failure or recursion.
export class Releasing {
    private readonly selected: borrow<Facts, selected>;
    private active: Uint32Vector;

    constructor(program: Program, selected: Facts, own: Uint32Vector) {
        this.selected = selected;
        this.active = zeros(program.types.count());
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (program.types.open(type)) {
                continue;
            }
            if (own.at(i) !== 0 || selected.ends.visible(type)) {
                this.active.replace(i, 1);
            }
        }
        selected.ends.spread(this.active);
    }

    has(type: TypeId): boolean {
        return this.active.at(type.position) !== 0;
    }

    // A particular supplier or close can have a more precise action answer.
    throws(type: TypeId): boolean {
        return this.selected.failures.release(type);
    }
    hookThrows(type: TypeId): boolean {
        const hook = this.selected.contents.fallibleHook(type);
        return hook !== null && this.selected.failures.body(hook.position);
    }
    group(type: TypeId): uint32 | null {
        return this.selected.contents.group(type);
    }
}

// A sequence starts at zero. Index the full prefix and the next word,
// so identical prefixes share space and no hash decides equivalence.
class ReleasePaths {
    private words: PairIndex;
    private keys: PairIndex;
    private at: uint32;

    constructor() {
        this.words = new PairIndex();
        this.keys = new PairIndex();
        this.at = 0;
    }

    private add(this: mut<ReleasePaths>, word: uint32): void {
        const next = this.words.count() + 1;
        this.at = this.words.insert(this.at, word, next) ?? next;
    }

    private part(this: mut<ReleasePaths>, form: uint32, position: uint32, child: uint32): void {
        if (child !== 0) {
            this.add(form);
            this.add(position);
            this.add(child);
        }
    }

    // Union arms are alternatives, not a sequence of unconditional ends.
    // Visit them in template order, independently of closed tag numbering.
    private arms(this: mut<ReleasePaths>, program: Program, type: TypeId, source: uint32, prior: Uint32Vector): void {
        const payload = optionalPayload(program, type);
        if (payload !== null) {
            this.part(1, 0, prior.at(payload.position));
            return;
        }
        const union = source === 0 ? type : new Id<TypeRow>(source - 1);
        for (let i: uint32 = 0; i < program.types.memberCount(union); i += 1) {
            const member = program.types.member(union, i);
            const closed = source === 0 ? member : arm(program.types, type, member);
            if (closed === null) {
                throw new Error("Missing release arm correspondence");
            }
            this.part(2, i, prior.at(closed.position));
        }
    }

    private parts(this: mut<ReleasePaths>, selected: Facts, type: TypeId, prior: Uint32Vector): void {
        for (let e = selected.contents.first(type); e !== 0; e = selected.contents.next(e)) {
            const edge = selected.contents.edge(e);
            const child = prior.at(edge.type.position);
            if (child === 0 || !ownedPart(selected.bodies, selected.index, selected.dispatch, type, edge)) {
                continue;
            }
            const path = edge.path;
            if (is<FieldPart>(path)) {
                this.part(3, path.position, child);
            } else if (is<ArgumentPart>(path)) {
                this.part(4, path.position, child);
            } else if (is<DeliveryPart>(path)) {
                this.part(5, path.position, child);
            } else if (is<CapturePart>(path)) {
                this.part(6, path.position, child);
            } else if (is<ImplementationPart>(path)) {
                this.part(7, 0, child);
            } else {
                throw new Error("Unknown owned release path");
            }
        }
    }

    key(
        this: mut<ReleasePaths>,
        program: Program,
        selected: Facts,
        type: TypeId,
        source: uint32,
        prior: Uint32Vector,
    ): uint32 {
        this.at = 0;
        const kind = program.types.kind(type);
        const plan = program.rows.cleanup(type);
        this.add(kind.library() ? kind.family().position + 1 : 0);
        this.add(kind.same(kindInterface) ? 1 : kind.same(kindCallable) ? 2 : kind.same(kindUnion) ? 3 : 0);
        this.add(plan !== null && plan.hook !== null ? 1 : 0);
        this.add(selected.failures.release(type) ? 1 : 0);
        this.add(selected.contents.fallibleHook(type) !== null ? 1 : 0);
        this.add(selected.needsExecutorRelease(type) ? 1 : 0);
        this.add(selected.contents.group(type) !== null ? 1 : 0);
        if (kind.same(kindUnion)) {
            this.arms(program, type, source, prior);
        } else {
            this.parts(selected, type, prior);
        }
        const group = this.keys.count() + 1;
        return this.keys.insert(prior.at(type.position), this.at, group) ?? group;
    }
}

export function releasePaths(
    program: Program,
    selected: Facts,
    sources: Uint32Vector,
    planned: Uint32Vector,
): Uint32Vector {
    const count = program.types.count();
    if (planned.count() !== count) {
        throw new Error("Expected one release mark per type");
    }
    let members = new Uint32Vector(count);
    let prior = zeros(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        const type = new Id<TypeRow>(i);
        if (planned.at(i) !== 0 && !program.types.open(type)) {
            members.append(i);
            prior.replace(i, planned.at(i));
        }
    }
    while (true) {
        let paths = new ReleasePaths();
        let next = zeros(count);
        let changed = false;
        for (let i: uint32 = 0; i < members.count(); i += 1) {
            const at = members.at(i);
            const key = paths.key(program, selected, new Id<TypeRow>(at), sources.at(at), prior);
            next.replace(at, key);
            if (key !== prior.at(at)) {
                changed = true;
            }
        }
        if (!changed) {
            return move(next);
        }
        prior = move(next);
    }
}
