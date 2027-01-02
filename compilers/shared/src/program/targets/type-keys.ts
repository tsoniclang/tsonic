import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { TemplateTypes } from "../../core/bodies/body.js";
import { Literal, type ExpressionKind } from "../../core/bodies/expressions.js";
import { ScalarConstant } from "../../core/storage/constant.js";
import { Error, is, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount } from "../../platform/list.js";
import type { Program } from "../rows/program.js";
import type { Use, Suspension } from "./control/events.js";
import type { SelectedBody, Invocation } from "./control/bodies.js";

// Only constant identity decisions cross an otherwise forwardable call.
// Full representative numbers would also propagate unrelated writer limits.
export class TypeKeys {
    private readonly prior: borrow<Uint32Vector, prior>;
    private edges: PairIndex;
    private prefix: uint32;
    // The arrow of the routine whose inside is read, and how deep it lies.
    private arrow: uint32;
    private depth: uint32;
    first: uint32;

    constructor(prior: Uint32Vector) {
        this.prior = prior;
        this.edges = new PairIndex();
        this.prefix = 0;
        this.arrow = 0;
        this.depth = 0;
        this.first = 0;
    }

    start(this: mut<TypeKeys>): void {
        this.prefix = 0;
        this.first = 0;
    }

    enter(this: mut<TypeKeys>, expression: uint32): void {
        if (this.depth === 0) {
            this.arrow = expression;
        }
        this.depth += 1;
    }

    leave(this: mut<TypeKeys>): void {
        this.depth -= 1;
    }

    private append(this: mut<TypeKeys>, word: uint32): void {
        const next = this.edges.count() + 1;
        this.prefix = this.edges.insert(this.prefix, word, next) ?? next;
    }

    // A reason names an expression of the routine, for an arrow the one that creates it.
    private found(this: mut<TypeKeys>, expression: uint32): void {
        if (this.prefix === 0) {
            this.first = this.depth === 0 ? expression : this.arrow;
        }
    }

    include(this: mut<TypeKeys>, program: Program, body: SelectedBody, open: TemplateTypes): void {
        for (let i: uint32 = 0; i < rowCount(open.identities); i += 1) {
            const site = rowAt(open.identities, i);
            const row = body.expression(body.expressionRef(site.expression));
            if (!row.reachable) {
                continue;
            }
            const literal: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
            if (!is<Literal>(literal)) {
                throw new Error("Missing selected type identity");
            }
            const value = program.value(literal.constant);
            if (!is<ScalarConstant>(value)) {
                throw new Error("Unresolved selected type identity");
            }
            this.found(site.expression);
            this.append(0);
            this.append(value.value.typeKeyPosition());
        }
    }

    forward(this: mut<TypeKeys>, expression: uint32, callee: uint32): void {
        const key = this.prior.at(callee);
        if (key !== 0) {
            this.found(expression);
            this.append(expression + 1);
            this.append(key);
        }
    }

    key(): uint32 {
        return this.prefix;
    }
}
