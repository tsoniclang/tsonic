import type { Id } from "@base/identity/id";
import { is, type mut, type uint32 } from "@platform/core";
import { Binary, type Expression, Negated, Variable } from "../tree/expression.js";
import { Literal } from "../tree/literal.js";
import type { Tree } from "../tree/tree.js";
import { binding } from "./names.js";
import { numberText } from "./numbers.js";
import type { Writer } from "./writer.js";

export function expression(out: mut<Writer>, tree: Tree, id: Id<Expression>): void {
    const row = tree.expressions.at(id);
    if (is<Literal>(row)) out.text(numberText(row));
    else if (is<Variable>(row)) out.text(binding(tree, row.name));
    else if (is<Negated>(row)) {
        out.text("!(");
        expression(out, tree, row.value);
        out.text(")");
    } else if (is<Binary>(row)) {
        out.text("(");
        expression(out, tree, row.left);
        out.text(row.operator.method ? ")." : " ");
        out.text(row.operator.text);
        out.text(row.operator.method ? "(" : " ");
        expression(out, tree, row.right);
        out.text(")");
    } else {
        out.text("crate::");
        out.text(row.module);
        out.text("::");
        out.text(row.name);
        out.text("(");
        for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
            if (i !== 0) out.text(", ");
            expression(out, tree, tree.expressions.item(row.inputs, i));
        }
        out.text(")");
    }
}
