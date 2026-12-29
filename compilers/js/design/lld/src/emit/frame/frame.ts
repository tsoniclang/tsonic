import { design } from "../../../design.js";
import { PairIndex } from "@base/identity/pair-index";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { type RuntimeFunction } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { type Expression } from "../../tree/expression.js";
import { Protect, type Statement } from "../../tree/statement.js";
import { type ExpressionId } from "./expression.js";
import type { Link } from "./link.js";
import { Storage } from "./storage.js";

export class FaultSite implements ImplicitlyCopyable {
    readonly operation: string;
    readonly start: uint32;
    readonly end: uint32;

    constructor(operation: string, start: uint32, end: uint32) {
        design();
    }
}

export function receipt(link: mut<Link>, body: Block): Protect {
    design();
}

export class Frame {
    link: mut<Link>;
    storage: Storage;
    labels: PairIndex;
    tallest: uint32;
    gave: boolean;
    executor: Id<Binding> | null;

    constructor(link: mut<Link>, slots: uint32) {
        design();
    }

    executorValue(this: mut<Frame>): ExpressionId {
        design();
    }

    push(this: mut<Frame>, value: ExpressionId): void {
        design();
    }

    contain(this: mut<Frame>, height: uint32): void {
        design();
    }

    take(this: mut<Frame>, count: uint32): void {
        design();
    }

    next(this: mut<Frame>): ExpressionId {
        design();
    }

    stable(value: ExpressionId): boolean {
        design();
    }

    outlives(value: ExpressionId, bindings: uint32): boolean {
        design();
    }

    settle(this: mut<Frame>, binding: Id<Binding>): void {
        design();
    }

    flush(this: mut<Frame>): void {
        design();
    }

    pending(): uint32 {
        design();
    }

    pop(this: mut<Frame>): ExpressionId {
        design();
    }

    statement(this: mut<Frame>, statement: Statement): void {
        design();
    }

    effect(this: mut<Frame>, value: ExpressionId): void {
        design();
    }

    include(this: mut<Frame>, statement: Id<Statement>): void {
        design();
    }

    keep(this: mut<Frame>, value: ExpressionId, wanted: string | null): ExpressionId {
        design();
    }

    enter(this: mut<Frame>): void {
        design();
    }

    leave(this: mut<Frame>): IdList<Statement> {
        design();
    }

    keys(this: mut<Frame>): ExpressionId {
        design();
    }

    returnedKey(this: mut<Frame>): ExpressionId {
        design();
    }

    finish(this: mut<Frame>): Block {
        design();
    }

    fault(this: mut<Frame>, test: ExpressionId, failure: RuntimeFunction, site: FaultSite): void {
        design();
    }

    locate(this: mut<Frame>, inputs: mut<IdList<Expression>>, site: FaultSite): void {
        design();
    }
}
