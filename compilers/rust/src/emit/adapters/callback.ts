import type { CallbackExecutor } from "@source/facts";
import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { borrow, mut } from "@platform/core";
import type { List } from "@platform/list";
import type { ArrowForm } from "../../tree/type.js";
import type { Binding } from "../../tree/binding.js";
import { type Expression, Indirect, Method, Variable } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";

export class CallbackInput {
    readonly source: Id<Expression>;
    readonly owned: boolean;
    readonly conversions: borrow<List<string>, conversions>;

    readonly executor: CallbackExecutor | null;
    readonly retained: boolean;

    constructor(
        source: Id<Expression>,
        ownedValue: boolean,
        conversions: List<string>,
        executor: CallbackExecutor | null,
        retained: boolean,
    ) {
        this.retained = retained;
        this.executor = executor;
        this.source = source;
        this.owned = ownedValue;
        this.conversions = conversions;
    }
}

export function invokeCallback(
    tree: mut<Tree>,
    local: Id<Binding>,
    ownedValue: boolean,
    args: IdList<Expression>,
    form: ArrowForm,
): Id<Expression> {
    const held = tree.expressions.add(new Variable(local));
    const functionRef = ownedValue ? tree.expressions.add(new Method(held, form.consumes ? "take" : "function")) : held;
    const values = tree.expressions.run(args);
    let call = new Indirect(functionRef, values, form.plain ? null : true);
    call.form = form;
    return tree.expressions.add(call);
}
