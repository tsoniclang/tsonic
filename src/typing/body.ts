import { PairIndex } from "../base/pair-index.js";
import { Arena } from "../base/arena.js";
import { IdList } from "../base/id-list.js";
import type { DeclarationId } from "../names/declaration.js";
import { type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import type { PassingMode, TypeId } from "../types/type-rows.js";
import { DirectCall, type ExpressionId, type Meaning, TypedExpression } from "./expressions.js";
import { Locals } from "./locals.js";
import { Known } from "./known.js";
import { type Action, Sequence, type StatementId, TypedStatement } from "./statements.js";

export class TypedRows {
    locals: Locals;
    known: Known;
    installations: PairIndex;
    expressions: Arena<TypedExpression>;
    statements: Arena<TypedStatement>;
    private arguments: IdList<TypedExpression>;
    private actions: IdList<TypedStatement>;

    constructor() {
        this.locals = new Locals();
        this.known = new Known();
        this.installations = new PairIndex();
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

    call(this: mut<TypedRows>, target: DeclarationId, receiver: ExpressionId | null,
        inputs: IdList<TypedExpression>): DirectCall {
        const first = this.arguments.count();
        if (receiver !== null) this.arguments.append(receiver);
        for (let i: uint32 = 0; i < inputs.count(); i += 1) this.arguments.append(inputs.at(i));
        return new DirectCall(target, first, this.arguments.count() - first);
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

export class BodyResult implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly access: PassingMode;
    readonly constructing: boolean;

    constructor(type: TypeId, access: PassingMode, constructing: boolean) {
        this.type = type;
        this.access = access;
        this.constructing = constructing;
    }
}

export class TypedBody {
    readonly rows: TypedRows;
    readonly root: StatementId;
    readonly result: BodyResult;
    readonly fallsThrough: boolean;

    constructor(rows: owned<TypedRows>, root: StatementId, result: BodyResult, fallsThrough: boolean) {
        this.rows = move(rows);
        this.root = root;
        this.result = result;
        this.fallsThrough = fallsThrough;
    }
}
