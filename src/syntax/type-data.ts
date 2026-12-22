import { Siblings, type Children } from "./children.js";
import { formConstructorTarget, formFunctionType, formGroupedType, formImplements, formNegativeArgument,
    formOriginField, formOriginMap, formTypeApplication, formTypeArguments, formTypeParameter,
    formTypeParameters, formUnionType, type SyntaxForm } from "./forms.js";
import { FunctionType, GroupedType, NegativeArgument, TypeApplication, TypeParameter, TypeSequence, UnionType,
    type TypeSyntax } from "./type-syntax.js";

export function typeSyntax(form: SyntaxForm, parts: Children): TypeSyntax | null {
    if (form.same(formTypeApplication)) return new TypeApplication(parts.at(0), parts.from(1));
    if (form.same(formTypeParameter)) return new TypeParameter(parts.at(0), parts.from(1));
    if (form.same(formFunctionType)) return new FunctionType(new Siblings(0, parts.count - 1), parts.last());
    if (form.same(formUnionType)) return new UnionType(parts.from(0));
    if (form.same(formGroupedType)) return new GroupedType(parts.at(0));
    if (form.same(formNegativeArgument)) return new NegativeArgument(parts.at(0));
    if (form.same(formTypeArguments) || form.same(formTypeParameters) || form.same(formOriginMap)
        || form.same(formOriginField) || form.same(formImplements) || form.same(formConstructorTarget)) {
        return new TypeSequence(form, parts.from(0));
    }
    return null;
}
