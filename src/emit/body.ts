import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import { Arithmetic, Compare, Not } from "@core/operations/compute";
import { BreakExit, Choose, ContinueExit, Leave, Loop, ReturnExit, Scope } from "@core/operations/control";
import type { Operation } from "@core/operations/operation";
import { Copy, Move, Write } from "@core/operations/transfer";
import type { Block } from "@core/storage/block";
import { is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf, unsupported } from "@program/targets/refusal";
import { Variable } from "../tree/expression.js";
import { Branch, Jump, Repeat, Return, type Statement } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import type { Frame } from "./frame/frame.js";
import { call } from "./operations/call.js";
import { compute } from "./operations/compute.js";
import { transfer } from "./operations/transfer.js";
import { operand } from "./slots/operand.js";

// Only value slots without language cleanup reach this writer.
export class Writer {
    readonly frame: Frame;

    constructor(frame: Frame) { this.frame = frame; }

    write(tree: mut<Tree>, program: Program, code: Verified, block: Block, out: mut<IdList<Statement>>): Refusal | null {
        for (let i: uint32 = 0; i < block.count; i += 1) {
            const id = code.body.rows.operation(block, i);
            if (!code.reached(id)) break;
            const row = code.body.rows.operations.at(id);
            const op = row.operation;
            if (is<Scope>(op)) {
                const reason = this.write(tree, program, code, op.body, out);
                if (reason !== null) return reason;
            } else {
                const statement = this.operation(tree, program, code, op);
                if (statement === null) return unsupported("RUST", "operation in a scalar function", siteOf(program, row.origin));
                if (is<Refusal>(statement)) return statement;
                out.append(tree.addStatement(statement));
            }
        }
        return null;
    }

    private operation(tree: mut<Tree>, program: Program, code: Verified, op: Operation): Statement | Refusal | null {
        if (is<Call>(op)) return call(tree, this.frame, program, code, op);
        if (is<Copy>(op) || is<Move>(op) || is<Write>(op)) return transfer(tree, this.frame, program, code, op);
        if (is<Arithmetic>(op) || is<Compare>(op) || is<Not>(op)) return compute(tree, this.frame, program, code, op);
        if (is<Leave>(op)) {
            const exit = op.exit;
            if (is<BreakExit>(exit)) return new Jump(exit.loop.position, false);
            if (is<ContinueExit>(exit)) return new Jump(exit.loop.position, true);
            if (!is<ReturnExit>(exit)) return null;
            const value = exit.value;
            if (value === null) return new Return(null);
            return new Return(tree.expressions.add(new Variable(this.frame.name(value))));
        }
        if (is<Choose>(op) || is<Loop>(op)) {
            let first = new IdList<Statement>();
            let second = new IdList<Statement>();
            const left = this.write(tree, program, code, is<Choose>(op) ? op.yes : op.body, first);
            if (left !== null) return left;
            const right = this.write(tree, program, code, is<Choose>(op) ? op.no : op.step, second);
            if (right !== null) return right;
            const a = tree.block(first);
            const b = tree.block(second);
            if (is<Loop>(op)) return new Repeat(op.mark.position, a, b);
            const test = operand(tree, this.frame, program, code, op.test);
            if (test === null) return null;
            return new Branch(test, a, b);
        }
        return null;
    }
}
