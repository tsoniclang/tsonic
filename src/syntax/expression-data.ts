import { Siblings, type Children } from "./children.js";
import { Arrow, Binary, Call, Conditional, Construct, Index, Member, Unary, type Expression } from "./expression.js";
import { formArrow, formArrowParameter, formAwait, formCall, formCoalesce, formConditional, formConstruct,
    formGroupedExpression, formIndex, formLogicalAnd, formLogicalNot, formLogicalOr, formMember,
    formStrictEqual, formStrictNotEqual, formTypeArguments, type SyntaxForm } from "./forms.js";
import { numericOperator } from "./operator-forms.js";

function arrow(parts: Children): Arrow {
    const explicit = parts.count > 1 && !parts.has(parts.count - 2, formArrowParameter);
    const count = parts.count - (explicit ? 2 : 1);
    return new Arrow(new Siblings(0, count), explicit ? parts.at(count) : null, parts.last());
}

export function expression(form: SyntaxForm, parts: Children, literalOnly: boolean): Expression | null {
    if (form.same(formCall)) {
        const types = parts.has(1, formTypeArguments) ? parts.at(1) : null;
        return new Call(parts.at(0), types, parts.from(types === null ? 1 : 2));
    }
    if (form.same(formConstruct)) return new Construct(parts.at(0), parts.from(1));
    if (form.same(formMember)) return new Member(parts.at(0), parts.at(1));
    if (form.same(formIndex)) return new Index(parts.at(0), parts.at(1));
    if (form.same(formConditional)) return new Conditional(parts.at(0), parts.at(1), parts.at(2));
    if (form.same(formArrow)) return arrow(parts);
    if (form.same(formGroupedExpression) || form.same(formLogicalNot) || form.same(formAwait)) {
        return new Unary(form, parts.at(0), literalOnly);
    }
    if (form.same(formLogicalAnd) || form.same(formLogicalOr) || form.same(formCoalesce)
        || form.same(formStrictEqual) || form.same(formStrictNotEqual)) {
        return new Binary(form, parts.at(0), parts.at(1), false);
    }
    if (numericOperator(form) === null) return null;
    if (parts.count === 1) return new Unary(form, parts.at(0), literalOnly);
    return new Binary(form, parts.at(0), parts.at(1), literalOnly);
}
