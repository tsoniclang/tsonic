import type { InstanceId, InstanceKey } from "@core/storage/key";
import { routineSubject } from "@program/targets/parameters/subject";
import { Host } from "@program/targets/control/bodies";
import { rowAt, rowCount } from "@platform/list";
import type { IdList } from "@base/identity/list";
import type { Groups } from "@program/targets/needs/groups";
import type { Definitions } from "@program/targets/definitions";
import { arity, argument } from "./union.js";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Cleanup } from "@core/storage/layout";
import { type borrow, is, move, type mut, type origins, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import { Releasing } from "@program/targets/releasing";
import { optionalPayload, type TypeContents } from "@program/types/type-contents";
import {
    kindArray,
    kindUnsafeCell,
    kindAsyncSequence,
    kindCallable,
    kindInterface,
    kindList,
    kindNominal,
    kindSequence,
    kindTask,
    kindUnion,
    steps,
} from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { Boxes, needsClone, placesOf } from "./box.js";
import { nativeOwner } from "./class.js";

function physicalEnds(program: Program, selection: Selection, boxes: Boxes): origins<Releasing, selection> {
    let native = zeros(program.types.count());
    const contents: borrow<TypeContents> = selection.facts.contents;
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        const kind = program.types.kind(type);
        // A copied platform handle has native destruction. It does not
        // acquire the release trait of an owned resource by being external.
        const resource = nativeOwner(program, type);
        const callable = kind.same(kindCallable) && selection.facts.outside.crosses(type);
        // A type parameter can put a copied handle and enclosing records
        // in a group without any corresponding recursive Rust storage.
        const indirect = kind.same(kindList) || kind.same(kindCallable) || boxes.has(type);
        if (
            resource ||
            (indirect && contents.group(type) !== null && !selection.facts.environmentFree(type)) ||
            kind.same(kindTask) ||
            steps(kind) ||
            kind.same(kindInterface) ||
            callable
        ) {
            native.replace(i, 1);
        }
    }
    return new Releasing(program, selection.facts, native);
}

export class EndPlan {
    readonly selection: borrow<Selection, selection>;
    readonly releasing: origins<Releasing, selection>;
    readonly boxes: Boxes;
    private readonly program: borrow<Program, program>;
    private readonly clones: Uint32Vector;
    private orderedEnds: Uint32Vector;

    constructor(program: Program, selection: Selection) {
        this.program = program;
        this.selection = selection;
        const places = placesOf(program, selection.facts.contents);
        const boxes = new Boxes(places);
        this.clones = needsClone(program, selection, places, boxes);
        this.releasing = physicalEnds(program, selection, boxes);
        this.boxes = move(boxes);
        this.walks = new PairIndex();
        this.orderedEnds = zeros(program.types.count());
        this.planEnds(program);
    }

    requireHook(this: mut<EndPlan>, owner: TypeId): void {
        this.orderedEnds.replace(owner.position, 1);
    }

    propagate(this: mut<EndPlan>): void {
        this.selection.facts.contents.owned().spread(this.orderedEnds);
    }

    operation(type: TypeId): uint32 {
        if (!this.ends(type) || this.nativeEnd(type)) {
            return 0;
        }
        const policy: uint32 = this.releasing.throws(type) ? 2 : 1;
        return this.caller(type) ? policy + 2 : policy;
    }

    bitwise(type: TypeId): boolean {
        return this.clones.at(type.position) === 0;
    }

    ends(type: TypeId): boolean {
        return this.releasing.has(type) && this.selection.facts.index.release(type);
    }

    caller(type: TypeId): boolean {
        if (this.selection.facts.driver.executor === null || !this.selection.facts.needsExecutorRelease(type)) {
            return false;
        }
        // Task and producer factories already installed their executor.
        const kind = this.program.types.kind(type);
        return !kind.same(kindTask) && !kind.same(kindSequence) && !kind.same(kindAsyncSequence);
    }

    private walks: PairIndex;

    stepGroup(type: TypeId): uint32 | null {
        const group = this.releasing.group(type);
        return group === null ? null : this.walks.lookup(group, this.caller(type) ? 1 : 0);
    }

    consumingEnd(type: TypeId): boolean {
        return this.ends(type) && !this.drops(this.program, type) && !this.nativeDescent(type);
    }

    nativeEnd(type: TypeId): boolean {
        return this.ends(type) && this.orderedEnds.at(type.position) === 0;
    }

    // An erased environment or interface may require a Step implementation
    // for its payload, even when the concrete owner could descend on its own.
    private erasedOwner(type: TypeId): boolean {
        const program: borrow<Program> = this.program;
        const parents = this.selection.facts.contents.owned();
        for (let at = parents.first(type.position); at !== 0; at = parents.next(at)) {
            const owner = new Id<TypeRow>(parents.target(at));
            const kind = program.types.kind(owner);
            if (kind.same(kindCallable) || kind.same(kindInterface)) {
                return true;
            }
        }
        return false;
    }

    descendingField(type: TypeId): uint32 | null {
        const program: borrow<Program> = this.program;
        const fields = program.fieldsOf(type);
        const group = this.stepGroup(type);
        if (fields === null || group === null || this.erasedOwner(type)) {
            return null;
        }
        let selected: uint32 | null = null;
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = program.field(program.at(fields, i));
            if (!field.content.owned()) {
                return null;
            }
            if (this.bitwise(field.type) && !this.ends(field.type)) {
                continue;
            }
            const child = this.stepGroup(field.type);
            if (child === null || child !== group || selected !== null) {
                return null;
            }
            if (this.erasedOwner(field.type)) {
                return null;
            }
            if (program.types.kind(field.type).same(kindList)) {
                if (!program.types.argument(field.type, 0).same(type)) {
                    return null;
                }
            } else {
                const payload = optionalPayload(program, field.type);
                if (payload === null || !payload.same(type) || !this.boxes.has(type)) {
                    return null;
                }
            }
            selected = i;
        }
        return selected;
    }

    nativeDescent(type: TypeId): boolean {
        if (
            !this.ends(type) ||
            this.releasing.group(type) === null ||
            this.releasing.throws(type) ||
            this.caller(type) ||
            this.selection.facts.contents.finish(type) ||
            this.selection.facts.contents.containsLoan(type)
        ) {
            return false;
        }
        const cleanup = this.program.cleanup(type);
        if (is<Cleanup>(cleanup) && cleanup.hook !== null) {
            return false;
        }
        const position = this.descendingField(type);
        if (position === null) {
            return false;
        }
        const part = this.selection.fieldExtraction(type, position);
        return !part.unknown && !part.taken && !part.ended;
    }

    // A variant contains just one payload. A plain struct preserves the
    // reverse source order only if at most one field has an end to run.
    private fieldDrop(program: Program, type: TypeId): boolean {
        if (this.releasing.group(type) !== null) {
            const kind = program.types.kind(type);
            if (kind.same(kindList)) {
                return this.nativeDescent(program.types.argument(type, 0));
            }
            const member = optionalPayload(program, type);
            return this.nativeDescent(member ?? type);
        }
        if (this.drops(program, type)) {
            return true;
        }
        if (
            this.caller(type) ||
            this.releasing.throws(type) ||
            this.selection.facts.contents.finish(type) ||
            this.selection.facts.contents.containsLoan(type)
        ) {
            return false;
        }
        const kind = program.types.kind(type);
        if (kind.same(kindUnion)) {
            return true;
        }
        if (kind.same(kindArray)) {
            const length = program.types.size(program.types.extent(type));
            if (length !== null && length <= 1) {
                return true;
            }
        }
        if (kind.same(kindList) || kind.same(kindArray)) {
            return this.nativeDescent(program.types.argument(type, 0));
        }
        if (!kind.same(kindNominal) || nativeOwner(program, type)) {
            return false;
        }
        const plan = program.cleanup(type);
        if (is<Cleanup>(plan) && plan.hook !== null) {
            return false;
        }
        const fields = program.fieldsOf(type);
        if (fields === null) {
            return false;
        }
        let found = false;
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = program.field(program.at(fields, i));
            if (field.content.owned() && this.releasing.has(field.type)) {
                if (found) {
                    return false;
                }
                found = true;
            }
        }
        return found;
    }

    // Drop borrows the receiver. No part can require a move from it, and
    // no reference may depend on extending a checked loan until unwinding.
    drops(program: Program, type: TypeId): boolean {
        if (this.orderedEnds.at(type.position) !== 0 || this.caller(type)) {
            return false;
        }
        if (!this.ends(type) || this.releasing.throws(type) || this.releasing.group(type) !== null) {
            return false;
        }
        if (
            program.implicit(type) ||
            this.selection.facts.contents.containsLoan(type) ||
            this.selection.facts.contents.finish(type)
        ) {
            return false;
        }
        const cleanup = program.cleanup(type);
        if (!is<Cleanup>(cleanup) || cleanup.hook === null) {
            return false;
        }
        const fields = program.fieldsOf(type);
        if (fields === null) {
            return false;
        }
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = program.field(program.at(fields, i));
            if (!field.content.owned() || this.releasing.has(field.type)) {
                return false;
            }
            if (!program.implicit(field.type) || !this.bitwise(field.type)) {
                const part = this.selection.fieldExtraction(type, i);
                // Replacement without a release is an assignment. Even a
                // refilled take, however, moves out of the Rust receiver.
                if (part.taken || part.unknown) {
                    return false;
                }
            }
        }
        return true;
    }

    private planEnds(this: mut<EndPlan>, program: Program): void {
        // A shared cycle can contain distinct native Step signatures.
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            const group = this.releasing.group(type);
            if (group !== null) {
                const context: uint32 = this.caller(type) ? 1 : 0;
                this.walks.insert(group, context, i);
            }
        }
        // A direct descent compares both ends of a recursive edge. All
        // group identities must be installed before those comparisons.
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (this.releasing.has(type) && (!this.ends(type) || !this.fieldDrop(program, type))) {
                this.orderedEnds.replace(i, 1);
            }
        }
        this.propagate();
    }
}

// The runtime delegates its container implementations to the operation
// on the element. Follow exactly those containers, including nested ones.
export function endSubject(program: Program, argumentType: TypeId): TypeId {
    let type = argumentType;
    while (true) {
        const payload = optionalPayload(program, type);
        const kind = program.types.kind(type);
        if (payload !== null) {
            type = payload;
        } else if (kind.same(kindList) || kind.same(kindArray) || kind.same(kindUnsafeCell)) {
            type = program.types.argument(type, 0);
        } else {
            return type;
        }
    }
}

// Total and fallible release may have different witnesses at the same slot.
export function endLink(links: PairIndex, owner: TypeId, slot: uint32, fails: boolean): boolean {
    const operation: uint32 = fails ? 2 : 1;
    return links.lookup(owner.position, slot * 2 + operation) !== null;
}

// Only the runtime carriers forward their marker. A local class resolves its own fields.
export function endLinks(
    program: Program,
    source: Definitions,
    groups: Groups,
    types: IdList<TypeRow>,
    foreign: PairIndex,
): PairIndex {
    let links = new PairIndex();
    if (foreign.count() === 0) {
        return move(links);
    }
    for (let i: uint32 = 0; i < types.count(); i += 1) {
        const type = types.at(i);
        const owner = groups.type(type);
        const width = arity(program, source, owner);
        for (let j: uint32 = 0; j < width; j += 1) {
            const value = endSubject(program, argument(program, source, owner, type, j));
            for (let action: uint32 = 1; action <= 2; action += 1) {
                if (foreign.lookup(value.position, action) !== null) {
                    links.insert(owner.position, j * 2 + action, 1);
                }
            }
        }
    }
    return move(links);
}

// A caller can supply a strict subset of the arguments of a callee.
// Match the End published by shared, independently of the member order.
export function endPolicies(groups: Groups, demands: PairIndex, foreign: PairIndex, origins: PairIndex): PairIndex {
    let routed = new PairIndex();
    let policies = new PairIndex();
    if (foreign.count() === 0) {
        return move(policies);
    }
    for (let i: uint32 = 0; i < demands.count(); i += 1) {
        const key = demands.rightAt(i);
        const operation = key % 4;
        if (foreign.lookup(demands.valueAt(i), operation) === null) {
            continue;
        }
        const first = groups.instance(new Id<InstanceKey>(demands.leftAt(i)));
        policies.insert(first.position, key, 1);
        const need = origins.lookup(first.position, key >> 2);
        if (need !== null) {
            routed.insert(need, operation, 1);
        }
    }
    for (let i: uint32 = 0; i < demands.count(); i += 1) {
        const first = groups.instance(new Id<InstanceKey>(demands.leftAt(i)));
        const key = demands.rightAt(i);
        const need = origins.lookup(first.position, key >> 2);
        if (need !== null && routed.lookup(need, key % 4) !== null) {
            policies.insert(first.position, key, 1);
        }
    }
    return move(policies);
}

function mixedEnd(ends: EndPlan, a: TypeId, b: TypeId): boolean {
    return !a.same(b) && (ends.operation(a) !== 0 || ends.operation(b) !== 0);
}

// A family can contain a native drop and an infallible release. Its
// parameter then needs the release operation whichever member came first.
export class Variation {
    varying: PairIndex;
    explicit: PairIndex;
    places: PairIndex;

    constructor() {
        this.varying = new PairIndex();
        this.explicit = new PairIndex();
        this.places = new PairIndex();
    }

    // Shared compares bindings and fields by position, separately from
    // the arguments. Two arguments can have the same closed type.
    place(this: mut<Variation>, ends: EndPlan, group: uint32, slot: uint32, a: TypeId, b: TypeId): void {
        if (mixedEnd(ends, a, b)) {
            this.places.insert(group, slot, 1);
        }
    }

    compareEnds(this: mut<Variation>, ends: EndPlan, group: uint32, slot: uint32, a: TypeId, b: TypeId): void {
        if (mixedEnd(ends, a, b)) {
            this.explicit.insert(group, slot, 1);
        }
    }

    // A single element may have an ordinary Rust destructor even when its
    // container must explicitly visit every live member in reverse order.
    ordered(program: Program, ends: EndPlan, id: InstanceId, position: uint32): boolean {
        if (this.explicit.lookup(id.position, position) !== null) {
            return true;
        }
        const body = ends.selection.body(id.position, new Host());
        for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
            const binding = rowAt(body.bindings, i);
            const open = binding.declared;
            if (open === null || !binding.mode.owned() || ends.operation(binding.type) === 0) {
                continue;
            }
            const kind = program.types.kind(open);
            if (!kind.same(kindList) && !kind.same(kindArray)) {
                continue;
            }
            const element = program.types.argument(open, 0);
            const slot = routineSubject(program, ends.selection, id).position(program, element);
            if (slot !== null && slot === position) {
                return true;
            }
        }
        return false;
    }
}
