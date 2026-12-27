import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { borrow, mut } from "@platform/core";
import type { List } from "@platform/list";
import type { Binding } from "../../tree/binding.js";
import { type Expression, Indirect, Method, Variable } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";

export class CallbackInput {
    readonly source: Id<Expression>;
    readonly owned: boolean;
    readonly conversions: borrow<List<string>, conversions>;

    constructor(source: Id<Expression>, ownedValue: boolean, conversions: List<string>) {
        this.source = source;
        this.owned = ownedValue;
        this.conversions = conversions;
    }
}

export function invokeCallback(tree: mut<Tree>, local: Id<Binding>, ownedValue: boolean, args: IdList<Expression>): Id<Expression> {
    const held = tree.expressions.add(new Variable(local));
    const functionRef = ownedValue ? tree.expressions.add(new Method(held, "function")) : held;
    const values = tree.expressions.run(args);
    return tree.expressions.add(new Indirect(functionRef, values, true));
}
