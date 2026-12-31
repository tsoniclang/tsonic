import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import { type mut, type uint32 } from "@platform/core";
import type { Binding } from "../tree/binding.js";
import type { Block } from "../tree/block.js";
import { type Expression } from "../tree/expression.js";
import type { ClassItem } from "../tree/module.js";
import type { ArrayPattern } from "../tree/statement.js";
import type { Routine } from "../tree/routine.js";
import type { Tree } from "../tree/tree.js";
import { Names } from "./names.js";
import { Writer } from "./writer.js";

export class Code {
    names: Names;
    out: Writer;

    /** [lld] Reserve legal authored labels first. At entry, record a legal name, a fixed escape or an available loop name with the active label id. Reuse by id until scope exit. */
    constructor(tree: Tree) {
        design();
    }

    declare(this: mut<Code>, binding: Id<Binding>): void {
        design();
    }
    /** [lld] Resolve this entire declaration group before printing any reference. */
    assign(this: mut<Code>, mark: uint32): void {
        design();
    }

    name(this: mut<Code>, binding: Id<Binding>): void {
        design();
    }

    /** [lld] Put attached documentation before deprecation. Keep a parameter note inside the parameter list. */
    note(this: mut<Code>, binding: Id<Binding>, line: boolean): void {
        design();
    }

    /** [lld] Use a compound assignment only for an outer arithmetic, shift or bitwise binary with the target binding as its left input. */
    expression(this: mut<Code>, id: Id<Expression>, least: uint32): void {
        design();
    }

    classItem(this: mut<Code>, item: ClassItem): void {
        design();
    }

    /** [lld] Print through the last statement, excluding a terminal bare return of the routine itself. */
    routine(this: mut<Code>, routine: Routine): void {
        design();
    }

    /** [lld] Print consecutive labels with one shared body. A single terminating transfer can follow its label directly. Use a block for declarations and a break for normal completion before another arm. */
    private caseBody(this: mut<Code>, body: Block, stop: boolean): void {
        design();
    }

    block(this: mut<Code>, block: Block): void {
        design();
    }

    /** [lld] Declare every binding in this scope, print the bracketed names and optional rest, then the source expression. */
    private arrayPattern(this: mut<Code>, row: ArrayPattern): void {
        design();
    }

    constant(this: mut<Code>, binding: Id<Binding>, value: Id<Expression>): void {
        design();
    }

    evaluate(this: mut<Code>, value: Id<Expression>): void {
        design();
    }
}
