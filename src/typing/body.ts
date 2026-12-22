import { Arena } from "../base/arena.js";
import { IdList } from "../base/id-list.js";
import type { DeclarationId } from "../names/declaration.js";
import { move, type mut, type owned, type uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import type { TypeId } from "../types/type-rows.js";
import { DirectCall, type ExpressionId, type Meaning, TypedExpression } from "./expressions.js";
import { Locals } from "./locals.js";
import { Known } from "./known.js";
import { type Action, Sequence, type StatementId, TypedStatement } from "./statements.js";

export class TypedRows {
    locals: Locals;
    known: Known;
    expressions: Arena<TypedExpression>;
    statements: Arena<TypedStatement>;
    private arguments: IdList<TypedExpression>;
    private actions: IdList<TypedStatement>;

    constructor() {
        this.locals = new Locals();
        this.known = new Known();
        this.expressions = new Arena<TypedExpression>();
        this.statements = new Arena<TypedStatement>();
        this.arguments = new IdList<TypedExpression>();
        this.actions = new IdList<TypedStatement>();
    }

    expression(this: mut<TypedRows>, node: NodeId, type: TypeId, meaning: Meaning): ExpressionId {
        this.known.record(this.expressions, meaning);
        return this.expressions.add(new TypedExpression(node, type, meaning));
    }

    statement(this: mut<TypedRows>, node: NodeId, action: Action): StatementId {
        return this.statements.add(new TypedStatement(node, action));
    }

    call(this: mut<TypedRows>, target: DeclarationId, inputs: IdList<TypedExpression>): DirectCall {
        const first = this.arguments.count();
        for (let i: uint32 = 0; i < inputs.count(); i += 1) this.arguments.append(inputs.at(i));
        return new DirectCall(target, first, inputs.count());
    }

    argument(call: DirectCall, position: uint32): ExpressionId {
        return this.arguments.at(call.first + position);
    }

    sequence(this: mut<TypedRows>, children: IdList<TypedStatement>): Sequence {
        const first = this.actions.count();
        for (let i: uint32 = 0; i < children.count(); i += 1) this.actions.append(children.at(i));
        return new Sequence(first, children.count());
    }

    child(sequence: Sequence, position: uint32): StatementId {
        return this.actions.at(sequence.first + position);
    }
}

export class TypedBody {
    readonly rows: TypedRows;
    readonly root: StatementId;
    readonly result: TypeId;
    readonly fallsThrough: boolean;

    constructor(rows: owned<TypedRows>, root: StatementId, result: TypeId, fallsThrough: boolean) {
        this.rows = move(rows);
        this.root = root;
        this.result = result;
        this.fallsThrough = fallsThrough;
    }
}
