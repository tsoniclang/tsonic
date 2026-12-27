import type { ImplicitlyCopyable } from "@platform/core";
import { Id } from "@base/identity/id";
import { Arm, Direct, type Prefix, type Verified } from "@core/bodies/verified";
import type { Operation, OperationId } from "@core/operations/operation";
import { Join } from "@core/operations/build";
import { Copy, Write } from "@core/operations/transfer";
import { Call } from "@core/operations/call";
import type { Slot } from "@core/storage/slot";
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
        if (this.mixed.has(key)) return null;
        const known = this.choices.get(key);
        if (known !== null) return known;
        const row = this.rows.get(key);
        if (row === null) throw new Error("Missing prefix step");
        let decision: boolean | null = row.canGive;
        if (!row.canGive && row.sources.count !== 0) {
            const first = code.source(code.at(row.sources, 0));
            if (is<Direct>(first)) decision = this.selected(code, first.step);
            else {
                decision = this.selected(code, first.store);
                for (let i: uint32 = 1; i < row.sources.count; i += 1) {
                    const arm = code.source(code.at(row.sources, i));
                    if (!is<Arm>(arm)) throw new Error("Mixed prefix source kinds");
                    const other = this.selected(code, arm.store);
                    if (other === null || decision === null || other !== decision) decision = null;
                }
            }
        }
        if (decision === null) this.mixed.add(key);
        else this.choices.set(key, decision);
        return decision;
    }
}

export class Prefixes {
    empty: Set<uint32>;
    skipFirst: Set<uint32>;
    writes: Map<uint32, Grant>;
    stores: Map<uint32, SetFlag>;

    constructor(code: Verified) {
        this.empty = new Set<uint32>();
        this.skipFirst = new Set<uint32>();
        this.writes = new Map<uint32, Grant>();
        this.stores = new Map<uint32, SetFlag>();
        if (code.prefixRowCount() === 0) return;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            if (is<Write>(code.body.row(id).operation)) this.index(code, id);
        }
    }

    private index(this: mut<Prefixes>, code: Verified, write: OperationId): void {
        const run = code.prefix(write);
        if (run.count === 0) return;
        let links = new Links();
        let type: TypeId | null = null;
        for (let i: uint32 = 0; i < run.count; i += 1) {
            const row = code.prefixRow(code.at(run, i));
            links.rows.set(row.step.position, row);
            if (!row.canGive) continue;
            const op = code.body.row(row.step).operation;
            if (is<Copy>(op)) type = code.body.slot(op.result).type;
            else if (is<Call>(op)) {
                const list = code.body.taken(code.body.at(op.inputs, 0));
                if (!is<Id<Slot>>(list)) throw new Error("Append needs a list");
                type = code.body.slot(list).type;
            } else throw new Error("Unknown prefix grant");
            this.empty.add(row.step.position);
        }
        if (type === null) return;
        const root = code.prefixRow(code.at(run, 0));
        const mixed = links.selected(code, root.step) === null;
        const flag = code.flagCount() + write.position;
        this.writes.set(write.position, new Grant(type, mixed ? flag : null));
        for (let i: uint32 = 0; i < run.count; i += 1) {
            const row = code.prefixRow(code.at(run, i));
            for (let j: uint32 = 0; j < row.sources.count; j += 1) {
                const source = code.source(code.at(row.sources, j));
                if (is<Arm>(source)) {
                    if (!mixed || !links.mixed.has(source.choice.position)) continue;
                    const decision = links.choices.get(source.store.position);
                    if (decision !== null) this.stores.set(source.store.position, new SetFlag(flag, decision, null));
                } else if (this.empty.has(source.step.position) && is<Join>(code.body.row(row.step).operation)) {
                    this.skipFirst.add(row.step.position);
                }
            }
        }
    }

    supplyEmpty(id: OperationId, operation: Operation, routine: mut<Routine>): boolean {
        if (!this.empty.has(id.position)) return false;
        if (is<Copy>(operation)) {
            let empty = new Assign(operation.result.position, new DefaultValue());
            empty.install = true;
            routine.statements.add(move(empty));
        }
        return true;
    }

    prepare(shapes: Shapes, code: Verified, id: OperationId, routine: mut<Routine>): void {
        const mark = this.stores.get(id.position);
        if (mark !== null) routine.statements.add(mark);
        const grant = this.writes.get(id.position);
        if (grant === null) return;
        const write = code.body.row(id).operation;
        if (!is<Write>(write) || !is<Id<Slot>>(write.value)) throw new Error("A linked write needs a held value");
        let target = placeValue(shapes, code.body, write.place);
        if (target === null) throw new Error("Missing prefix destination");
        let held = new Reference(write.value.position);
        if (tagged(shapes.program, code.body.place(write.place).type)) {
            target.fields.add(new Member("Data", null));
            target.fields.add(new Member("a", armTag(shapes.program, grant.type)));
        }
        if (tagged(shapes.program, code.body.slot(write.value).type)) {
            held.fields.add(new Member("Data", null));
            held.fields.add(new Member("a", armTag(shapes.program, grant.type)));
        }
        if (grant.flag !== null) routine.flags.add(grant.flag);
        const text = shapes.program.types.kind(grant.type).same(kindString);
        routine.statements.add(new Extend(move(target), move(held), text, grant.flag));
    }
}
