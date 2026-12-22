import { Arena } from "../base/arena.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import type { PassingMode, TypeId } from "../types/type-rows.js";
import { ArrayValue, DirectCall, type ExpressionId, type Meaning, TypedExpression, View } from "./expressions.js";
import { Known } from "./known.js";
import { Locals } from "./locals.js";
import { Places } from "./paths.js";
import { type Action, Sequence, type StatementId, TypedStatement } from "./statements.js";
import type { Selected } from "./targets.js";

export class Boundary implements ImplicitlyCopyable {
    readonly locals: uint32;
    readonly declarations: uint32;
    readonly expressions: uint32;
    readonly statements: uint32;
    readonly arguments: uint32;
    readonly actions: uint32;
    readonly known: uint32;

    constructor(rows: TypedRows, inputs: uint32, actions: uint32) {
        this.locals = rows.locals.count();
        this.declarations = rows.locals.mark();
        this.expressions = rows.expressions.count();
        this.statements = rows.statements.count();
        this.arguments = inputs;
        this.actions = actions;
        this.known = rows.known.mark();
    }
}

export class TypedRows {
    places: Places;
    locals: Locals;
    known: Known;
    installations: PairIndex;
    refused: PairIndex;
    // The roots of the expressions that are reached and can fail.
    private failing: PairIndex;
    expressions: Arena<TypedExpression>;
    statements: Arena<TypedStatement>;
    private arguments: IdList<TypedExpression>;
    private actions: IdList<TypedStatement>;

    constructor() {
        this.places = new Places();
        this.locals = new Locals();
        this.known = new Known();
        this.installations = new PairIndex();
        this.refused = new PairIndex();
        this.failing = new PairIndex();
        this.expressions = new Arena<TypedExpression>();
        this.statements = new Arena<TypedStatement>();
        this.arguments = new IdList<TypedExpression>();
        this.actions = new IdList<TypedStatement>();
    }

    boundary(): Boundary { return new Boundary(this, this.arguments.count(), this.actions.count()); }

    rewind(this: mut<TypedRows>, mark: Boundary): void {
        while (this.statements.count() > mark.statements) this.statements.pop();
        this.arguments.truncate(mark.arguments);
        this.actions.truncate(mark.actions);
        this.places.discardFrom(mark.expressions);
        while (this.failing.count() !== 0 && this.failing.leftAt(this.failing.count() - 1) >= mark.expressions) this.failing.pop();
        this.known.rewind(mark.expressions, mark.known);
        while (this.expressions.count() > mark.expressions) this.expressions.pop();
        this.locals.discardFrom(mark.locals, mark.declarations);
    }

    expression(this: mut<TypedRows>, node: NodeId, type: TypeId, meaning: Meaning): ExpressionId {
        this.known.record(this.expressions, meaning);
        const id = this.expressions.add(new TypedExpression(node, type, meaning));
        this.places.record(id, meaning);
        return id;
    }

    // A statement can use the place under the last view.
    fail(this: mut<TypedRows>, id: ExpressionId): void {
        const meaning = this.expressions.at(id).meaning;
        if (is<View>(meaning)) this.failing.insert(meaning.base.position, 0, 0);
        this.failing.insert(id.position, 0, 0);
    }

    fails(id: ExpressionId): boolean { return this.failing.lookup(id.position, 0) !== null; }

    statement(this: mut<TypedRows>, node: NodeId, action: Action): StatementId {
        return this.statements.add(new TypedStatement(node, action));
    }

    call(this: mut<TypedRows>, target: Selected, receiver: ExpressionId | null,
        inputs: IdList<TypedExpression>): DirectCall {
        const first = this.arguments.count();
        if (receiver !== null) this.arguments.append(receiver);
        this.append(inputs);
        return new DirectCall(target, first, this.arguments.count() - first);
    }

    private append(this: mut<TypedRows>, inputs: IdList<TypedExpression>): void {
        for (let i: uint32 = 0; i < inputs.count(); i += 1) this.arguments.append(inputs.at(i));
    }

    array(this: mut<TypedRows>, element: TypeId, inputs: IdList<TypedExpression>, fill: boolean): ArrayValue {
        const first = this.arguments.count();
        this.append(inputs);
        return new ArrayValue(element, first, inputs.count(), fill);
    }

    argument(first: uint32, position: uint32): ExpressionId {
        return this.arguments.at(first + position);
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
