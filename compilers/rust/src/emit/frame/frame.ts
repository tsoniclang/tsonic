import { type Traversal } from "../../tree/statement.js";
import { move, is, Error } from "@platform/core";
import { rowCount, rowAt } from "@platform/list";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { PairIndex } from "@base/identity/pair-index";
import { StatementRef } from "@core/bodies/structure";

import { Binding } from "../../tree/binding.js";
import type { Type } from "../../tree/type.js";
import type { Guard } from "@program/targets/control/events";
import type { BindingRef, Point } from "@core/bodies/structure";
import type { borrow, mut, owned, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { SelectedBody } from "@program/targets/control/bodies";

import type { Block } from "../../tree/block.js";
import type { Statement } from "../../tree/statement.js";
import type { Home } from "./bindings.js";
import type { Tree } from "../../tree/tree.js";
import { Id } from "@base/identity/id";
import type { Expression } from "../../tree/expression.js";

export type ExpressionId = Id<Expression>;

export class Frame {
    tree: mut<Tree, tree>;
    readonly owner: uint32;
    readonly storage: List<Home>;
    context: uint32;
    private blocks: Uint32Vector;
    private pending: IdList<Statement>;
    private flags: PairIndex;
    private parts: PairIndex;
    private handlers: PairIndex;
    selectedFailure: Block | null;
    rememberFailure: boolean;
    replacement: ExpressionId | null;
    replacementPlace: ExpressionId | null;
    sample: PairIndex;
    routes: IdList<Statement>;
    routeLabels: Uint32Vector;
    carrying: PairIndex;
    currentLoop: uint32;
    result: ExpressionId | null;
    environment: Id<Binding> | null;
    cursor: Id<Binding> | null;
    iterator: Traversal | null;
    closing: Block | null;
    outstanding: BindingRef | null;
    private points: PairIndex;
    private joins: PairIndex;
    readonly first: uint32;
    name(id: BindingRef): Id<Binding> {
        if (id.owner.serial !== this.owner || id.position >= rowCount(this.storage))
            throw new Error("Invalid Rust binding reference");
        return new Id<Binding>(this.first + id.position);
    }
    expression(this: mut<Frame>, value: Expression): ExpressionId {
        return this.tree.expressions.add(value);
    }
    flag(this: mut<Frame>, guard: Guard): Id<Binding> {
        const scope = guard.scope.position;
        const found = this.flags.lookup(scope, guard.position);
        if (found !== null) return new Id<Binding>(found);
        const id = this.tree.bindings.add(new Binding(null, null, false, null));
        this.flags.insert(scope, guard.position, id.position);
        return id;
    }
    type(id: BindingRef): Type {
        const type = rowAt(this.storage, id.position).type;
        if (type === null) throw new Error("Missing Rust storage type");
        return this.tree.types.at(type);
    }

    constructor(tree: mut<Tree>, body: SelectedBody, storage: owned<List<Home>>) {
        this.first = tree.bindings.count() - rowCount(storage);
        this.tree = tree;
        this.owner = body.owner.serial;
        this.storage = move(storage);

        this.context = 0;
        this.blocks = new Uint32Vector(0xffff_ffff);
        this.pending = new IdList<Statement>();
        this.flags = new PairIndex();
        this.parts = new PairIndex();
        this.handlers = new PairIndex();
        this.sample = new PairIndex();
        this.selectedFailure = null;
        this.rememberFailure = false;
        this.replacement = null;
        this.replacementPlace = null;
        this.routes = new IdList<Statement>();
        this.carrying = new PairIndex();
        this.routeLabels = new Uint32Vector(0xffff_ffff);
        this.currentLoop = 0;
        this.result = null;
        this.environment = null;
        this.cursor = null;
        this.iterator = null;
        this.closing = null;
        this.outstanding = null;
        this.points = new PairIndex();
        this.joins = new PairIndex();
        this.blocks.append(0);
    }
    statement(this: mut<Frame>, value: owned<Statement>): void {
        this.pending.append(this.tree.addStatement(value));
    }
    local(this: mut<Frame>, id: BindingRef): ExpressionId {
        const name = this.name(id);
        return this.tree.read(name);
    }
    destination(this: mut<Frame>, point: Point, context: uint32): uint32 {
        const node = point.node;
        const pos = is<StatementRef>(node) ? node.position * 2 : node.position * 2 + 1;
        const number = this.points.lookup(pos, point.phase);
        const index = number === null ? this.points.count() : number;
        if (number === null) this.points.insert(pos, point.phase, index);
        const label = this.joins.lookup(index, context);
        if (label !== null) return label;
        const next = this.joins.count();
        this.joins.insert(index, context, next);
        return next;
    }
    begin(this: mut<Frame>): void {
        this.blocks.append(this.pending.count());
    }
    end(this: mut<Frame>): Block {
        const start = this.blocks.pop();
        let block = new IdList<Statement>();
        for (let i: uint32 = start; i < this.pending.count(); i += 1) block.append(this.pending.at(i));
        this.pending.truncate(start);
        return this.tree.block(block);
    }
    part(this: mut<Frame>, id: BindingRef, index: uint32): Id<Binding> {
        const found = this.parts.lookup(id.position, index);
        if (found !== null) return new Id<Binding>(found);
        const key = this.fresh();
        this.parts.insert(id.position, index, key.position);
        return key;
    }
    fresh(this: mut<Frame>): Id<Binding> {
        return this.tree.bindings.add(new Binding(null, null, false, null));
    }
    handler(this: mut<Frame>, index: uint32): Id<Binding> {
        const found = this.handlers.lookup(index, 0);
        if (found !== null) return new Id<Binding>(found);
        const key = this.fresh();
        this.handlers.insert(index, 0, key.position);
        return key;
    }
}
