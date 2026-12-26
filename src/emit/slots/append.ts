import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import { Join } from "@core/operations/build";
import { Copy, Write } from "@core/operations/transfer";
import type { Block } from "@core/storage/block";
import { TextConstant, type Constant } from "@core/storage/constant";
import { isTemporary, type Slot } from "@core/storage/slot";
import { is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindString } from "@types/domains/domains";
import { Address, Builtin, Cloned, type Expression } from "../../tree/expression.js";
import { Evaluate } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Ending } from "../releases/ending.js";
import { Access, place } from "../values/place.js";
import { constant } from "../values/constant.js";

export class Extension {
    readonly statement: Evaluate;
    readonly count: uint32;

    constructor(statement: Evaluate, count: uint32) {
        this.statement = statement;
        this.count = count;
    }
}

function once(ending: Ending, code: Verified, id: Id<Slot>): boolean {
    return ending.uses.at(id.position) === 1 && isTemporary(code.body.rows.slots.at(id));
}

// The assignment holds the same place through the read, join and write.
// Only a text copy may intervene. No call, branch or release can observe
// the old value or the removed temporaries in that interval.
export function extension(tree: mut<Tree>, ending: Ending, program: Program, code: Verified, block: Block): Extension | null {
    if (block.count < 3) return null;
    const first = code.body.rows.operations.at(code.body.rows.operation(block, 0)).operation;
    if (!is<Copy>(first) || first.written || !once(ending, code, first.result)) return null;
    if (!program.types.kind(code.body.rows.slots.at(first.result).type).same(kindString)) return null;
    const part = code.body.rows.operations.at(code.body.rows.operation(block, 1)).operation;
    const count: uint32 = is<Copy>(part) ? 4 : 3;
    if (block.count < count) return null;
    const join = code.body.rows.operations.at(code.body.rows.operation(block, count - 2)).operation;
    if (!is<Join>(join) || join.parts.count !== 2 || !once(ending, code, join.result)) return null;
    const write = code.body.rows.operations.at(code.body.rows.operation(block, count - 1)).operation;
    if (!is<Write>(write) || !write.place.same(first.place)) return null;
    const result = write.value;
    if (!is<Id<Slot>>(result) || !result.same(join.result)) return null;
    const left = code.body.rows.taken.at(code.body.rows.pool.at(join.parts, 0));
    if (!is<Id<Slot>>(left) || !left.same(first.result)) return null;
    for (let i: uint32 = 0; i < count; i += 1) {
        const id = code.body.rows.operation(block, i);
        if (!code.reached(id) || ending.needed(id) || ending.lists.of(code.facts.operations.at(id).previous) !== 0) return null;
    }
    const right = code.body.rows.taken.at(code.body.rows.pool.at(join.parts, 1));
    let suffix: Id<Expression> | null = null;
    if (is<Copy>(part)) {
        if (!is<Id<Slot>>(right) || !right.same(part.result) || !once(ending, code, right)) return null;
        if (!program.types.kind(code.body.rows.slots.at(right).type).same(kindString)) return null;
        const value = place(tree, ending.frame, program, code, new Access(part.place, false));
        if (value === null) return null;
        suffix = tree.expressions.add(new Cloned(value));
    } else if (is<Id<Constant>>(right) && is<TextConstant>(program.rows.constants.at(right))) {
        suffix = constant(tree, program, right);
    }
    if (suffix === null) return null;
    const target = place(tree, ending.frame, program, code, new Access(write.place, true));
    if (target === null) return null;
    let args = new IdList<Expression>();
    // Evaluate the suffix before taking the exclusive reference, including s += s.
    args.append(suffix);
    args.append(tree.expressions.add(new Address(target, true, true)));
    const run = tree.expressions.run(args);
    const call = tree.expressions.add(new Builtin("tsonic_runtime::words::extend", run, false));
    return new Extension(new Evaluate(call), count);
}
