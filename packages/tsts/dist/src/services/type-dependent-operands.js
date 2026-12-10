import { intrinsicTypeKinds, IntrinsicTypeKindNoInfer } from "../internal/checker/checker/state.js";
import { LinkStore_TryGet } from "../internal/core/linkstore.js";
import { Checker_isNoInferType } from "../internal/checker/checker/inference.js";
import { Type_AsIndexType, Type_AsSubstitutionType, Type_AsTemplateLiteralType, TypeFlagsIndex, TypeFlagsSubstitution, TypeFlagsTemplateLiteral } from "../internal/checker/types.js";
function owns(checker, type, family) {
    return checker !== undefined && type?.checker === checker && (type.flags & family) !== 0 && type.data.AsType() === type;
}
export function readTypeKeyOfComponents(checker, type) {
    if (!owns(checker, type, TypeFlagsIndex))
        return undefined;
    const index = Type_AsIndexType(type);
    const target = index?.target;
    if (index === undefined || target === undefined || target.checker !== checker)
        return undefined;
    return Object.freeze({ target, indexFlags: index.indexFlags });
}
export function readTypeSubstitutionComponents(checker, type) {
    if (!owns(checker, type, TypeFlagsSubstitution))
        return undefined;
    const substitution = Type_AsSubstitutionType(type);
    const base = substitution?.baseType;
    const constraint = substitution?.constraint;
    if (base === undefined || constraint === undefined || base.checker !== checker || constraint.checker !== checker)
        return undefined;
    return Checker_isNoInferType(checker, type)
        ? Object.freeze({ kind: "no-infer", base })
        : Object.freeze({ kind: "constrained", base, constraint });
}
export function isNoInferApplication(checker, annotation, selected) {
    const resolved = LinkStore_TryGet(checker.typeNodeLinks, annotation);
    const actual = resolved?.resolvedType;
    if (resolved === undefined || actual === undefined
        || actual !== selected && !(Checker_isNoInferType(checker, actual) && Type_AsSubstitutionType(actual)?.baseType === selected)
        || resolved.resolutionFailure !== undefined
        || resolved.grammarFailure !== undefined || resolved.declarationFailure !== undefined)
        return false;
    const symbol = LinkStore_TryGet(checker.symbolNodeLinks, annotation)?.resolvedSymbol;
    return symbol !== undefined && intrinsicTypeKinds.get(symbol.Name) === IntrinsicTypeKindNoInfer
        && LinkStore_TryGet(checker.typeAliasLinks, symbol)?.declaredType === checker.intrinsicMarkerType;
}
export function readTypeTemplateLiteralComponents(checker, type) {
    if (!owns(checker, type, TypeFlagsTemplateLiteral))
        return undefined;
    const template = Type_AsTemplateLiteralType(type);
    if (template === undefined || template.texts.length !== template.types.length + 1)
        return undefined;
    return Object.freeze({ texts: template.texts, types: template.types });
}
//# sourceMappingURL=type-dependent-operands.js.map