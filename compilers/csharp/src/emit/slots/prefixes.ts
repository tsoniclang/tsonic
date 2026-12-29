import type { ImplicitlyCopyable } from "@platform/core";
import { Id } from "@base/identity/id";
import { Arm, Direct, type Prefix, type Verified } from "@core/bodies/verified";
import { Install, Possible, Replace } from "@core/bodies/release";
import type { Operation, OperationId } from "@core/operations/operation";
import { Join } from "@core/operations/build";
import { Copy, Write } from "@core/operations/transfer";
import { Call } from "@core/operations/call";
import type { Slot } from "@core/storage/slot";
import type { PlaceId } from "@core/storage/place";
import { Site, type Nesting } from "@program/reads/nesting";
import type { TypeId } from "@types/rows/type-rows";
import { kindString } from "@types/domains/domains";
import { armTag, tagged } from "../../layout/union.js";
import type { Shapes } from "../../layout/size.js";
import type { Routine } from "../../tree/routine.js";
import { DefaultValue, Member, Reference } from "../../tree/expression.js";
import { Assign, Extend, SetFlag } from "../../tree/statement.js";
import { placeValue } from "../values/place.js";

class Grant implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly flag: uint32 | null;
    constructor(type: TypeId, flag: uint32 | null) {
        this.type = type;
        this.flag = flag;
    }
}

// Follow only the published links. An Arm always identifies the store
// that executes. No condition has to be evaluated or read a second time.
class Links {
    rows: Map<uint32, Prefix>;
    choices: Map<uint32, boolean>;
    mixed: Set<uint32>;
    constructor() {
        this.rows = new Map<uint32, Prefix>();
        this.choices = new Map<uint32, boolean>();
        this.mixed = new Set<uint32>();
    }

    selected(this: mut<Links>, code: Verified, step: OperationId): boolean | null {
        const key = step.position;
        if (this.mixed.contains(key)) {
            return null;
        }
        const known = this.choices.get(key);
        if (known !== null) {
            return known;
        }
        const row = this.rows.get(key);
        if (row === null) {
            throw new Error("Missing prefix step");
        }
        const sources = row.sources;
        let decision: boolean | null = row.canGive;
        if (!row.canGive && sources.count !== 0) {
            const first = code.source(code.at(sources, 0));
            if (is<Direct>(first)) {
                decision = this.selected(code, first.step);
            } else {
                decision = this.selected(code, first.store);
                for (let i: uint32 = 1; i < sources.count; i += 1) {
                    const arm = code.source(code.at(sources, i));
                    if (!is<Arm>(arm)) {
                        throw new Error("Mixed prefix source kinds");
                    }
                    const other = this.selected(code, arm.store);
                    if (other === null || decision === null || other !== decision) {
                        decision = null;
                    }
                }
            }
        }
        if (decision === null) {
            this.mixed.insert(key);
        } else {
            this.choices.set(key, decision);
        }
        return decision;
    }
}

// An adjacent Install can consume both the extension and its destination.
// Leave all selectors, flag changes and later work on their supplied route.
function adjacent(code: Verified, write: OperationId): boolean {
    const starts = code.starts(write);
    let found = false;
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const start = code.at(starts, i);
        if (!is<Replace>(code.start(start).site)) {
            continue;
        }
        const answer = code.answer(start);
        if (!is<Possible>(answer)) {
            continue;
        }
        const first = code.route(answer.route).first;
        if (first === null) {
            return false;
        }
        const action = code.action(first).work;
        if (!is<Install>(action) || !action.write.same(write)) {
            return false;
        }
        found = true;
    }
    return found;
}

export class Prefixes {
    empty: Set<uint32>;
    skipFirst: Set<uint32>;
    writes: Map<uint32, Grant>;
    stores: Map<uint32, SetFlag>;
    private direct: Map<uint32, PlaceId>;
    private nested: Set<uint32>;

    constructor(code: Verified, shapes: Shapes, nesting: Nesting, routine: mut<Routine>) {
        this.empty = new Set<uint32>();
        this.skipFirst = new Set<uint32>();
        this.writes = new Map<uint32, Grant>();
        this.stores = new Map<uint32, SetFlag>();
        this.direct = new Map<uint32, PlaceId>();
        this.nested = new Set<uint32>();
        if (code.prefixRowCount() === 0) {
            return;
        }
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            if (!is<Write>(code.body.row(id).operation)) {
                continue;
            }
            this.index(code, id);
            const grant = this.writes.get(id.position);
            if (grant !== null && grant.flag === null && shapes.program.types.kind(grant.type).same(kindString)) {
                this.nest(code, id, nesting, routine);
            }
        }
    }

    private nest(this: mut<Prefixes>, code: Verified, id: OperationId, nesting: Nesting, routine: mut<Routine>): void {
        const write = code.body.row(id).operation;
        if (!is<Write>(write)) {
            return;
        }
        const result = nesting.at(new Site(id, 0));
        if (result === null || !result.here || !this.skipFirst.contains(result.producer.position)) {
            return;
        }
        const join = code.body.row(result.producer).operation;
        if (!is<Join>(join) || join.parts.count !== 2) {
            return;
        }
        const type = code.body.slot(join.result).type;
        if (!code.body.place(write.place).type.same(type)) {
            return;
        }
        const first = nesting.at(new Site(result.producer, 0));
        const last = nesting.at(new Site(result.producer, 1));
        if (
            first === null ||
            !first.here ||
            !this.empty.contains(first.producer.position) ||
            last === null ||
            !last.here
        ) {
            return;
        }
        const prefix = code.body.row(first.producer).operation;
        const suffix = code.body.row(last.producer).operation;
        if (!is<Copy>(prefix) || !is<Copy>(suffix) || !code.body.place(suffix.place).type.same(type)) {
            return;
        }
        if (!adjacent(code, id)) {
            return;
        }
        this.direct.set(id.position, suffix.place);
        this.nested.insert(first.producer.position);
        this.nested.insert(last.producer.position);
        this.nested.insert(result.producer.position);
        routine.omitted.insert(prefix.result.position);
        routine.omitted.insert(suffix.result.position);
        routine.omitted.insert(join.result.position);
    }

    install(shapes: Shapes, code: Verified, work: Install, routine: mut<Routine>): boolean {
        const source = this.direct.get(work.write.position);
        if (source === null) {
            return false;
        }
        const target = placeValue(shapes, code.body, work.place);
        let suffix = placeValue(shapes, code.body, source);
        if (target === null || suffix === null) {
            throw new Error("Missing text extension location");
        }
        routine.add(new Extend(move(target), move(suffix), true, null, true));
        return true;
    }

    private index(this: mut<Prefixes>, code: Verified, write: OperationId): void {
        const run = code.prefix(write);
        if (run.count === 0) {
            return;
        }
        let links = new Links();
        let type: TypeId | null = null;
        for (let i: uint32 = 0; i < run.count; i += 1) {
            const row = code.prefixRow(code.at(run, i));
            links.rows.set(row.step.position, row);
            if (!row.canGive) {
                continue;
            }
            const op = code.body.row(row.step).operation;
            if (is<Copy>(op)) {
                type = code.body.slot(op.result).type;
            } else if (is<Call>(op)) {
                const list = code.body.taken(code.body.at(op.inputs, 0));
                if (!is<Id<Slot>>(list)) {
                    throw new Error("Append needs a list");
                }
                type = code.body.slot(list).type;
            } else {
                throw new Error("Unknown prefix grant");
            }
            this.empty.insert(row.step.position);
        }
        if (type === null) {
            return;
        }
        const root = code.prefixRow(code.at(run, 0));
        const mixed = links.selected(code, root.step) === null;
        const flag = code.flagCount() + write.position;
        this.writes.set(write.position, new Grant(type, mixed ? flag : null));
        for (let i: uint32 = 0; i < run.count; i += 1) {
            const row = code.prefixRow(code.at(run, i));
            for (let j: uint32 = 0; j < row.sources.count; j += 1) {
                const source = code.source(code.at(row.sources, j));
                if (is<Arm>(source)) {
                    if (!mixed || !links.mixed.contains(source.choice.position)) {
                        continue;
                    }
                    const decision = links.choices.get(source.store.position);
                    if (decision !== null) {
                        this.stores.set(source.store.position, new SetFlag(flag, decision, null));
                    }
                } else if (this.empty.contains(source.step.position) && is<Join>(code.body.row(row.step).operation)) {
                    this.skipFirst.insert(row.step.position);
                }
            }
        }
    }

    supplyEmpty(id: OperationId, operation: Operation, routine: mut<Routine>): boolean {
        if (this.nested.contains(id.position)) {
            return true;
        }
        if (!this.empty.contains(id.position)) {
            return false;
        }
        if (is<Copy>(operation)) {
            let empty = new Assign(operation.result.position, new DefaultValue());
            empty.install = routine.slots[operation.result.position].type.storage();
            routine.add(move(empty));
        }
        return true;
    }

    prepare(shapes: Shapes, code: Verified, id: OperationId, routine: mut<Routine>): void {
        const mark = this.stores.get(id.position);
        if (mark !== null) {
            routine.add(mark);
        }
        const grant = this.writes.get(id.position);
        if (grant === null || this.direct.containsKey(id.position)) {
            return;
        }
        const write = code.body.row(id).operation;
        if (!is<Write>(write) || !is<Id<Slot>>(write.value)) {
            throw new Error("A linked write needs a held value");
        }
        let target = placeValue(shapes, code.body, write.place);
        if (target === null) {
            throw new Error("Missing prefix destination");
        }
        let held = new Reference(write.value.position);
        if (tagged(shapes.program, code.body.place(write.place).type)) {
            target.fields.push(new Member("Data", null));
            target.fields.push(new Member("a", armTag(shapes.program, grant.type)));
        }
        if (tagged(shapes.program, code.body.slot(write.value).type)) {
            held.fields.push(new Member("Data", null));
            held.fields.push(new Member("a", armTag(shapes.program, grant.type)));
        }
        if (grant.flag !== null) {
            routine.flags.push(grant.flag);
        }
        const text = shapes.program.types.kind(grant.type).same(kindString);
        routine.add(new Extend(move(target), move(held), text, grant.flag, false));
    }
}
