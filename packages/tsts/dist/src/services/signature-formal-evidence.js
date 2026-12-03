import { Node_Parameters, Node_Symbol, Node_Type } from "../internal/ast/ast.js";
import { CheckFlagsInstantiated } from "../internal/ast/checkflags.js";
import { AsParameterDeclaration, AsTypeReferenceNode, AsUnionTypeNode } from "../internal/ast/generated/casts.js";
import { KindIdentifier, KindParameter, KindTypeParameter, KindUnionType } from "../internal/ast/generated/kinds.js";
import { IsTupleTypeNode } from "../internal/ast/generated/predicates.js";
import { IsFunctionLike } from "../internal/ast/utilities.js";
import { originalSignatureDeclaration, completedAnnotationSource } from "../internal/checker/checker/source-type-answers.js";
import { getTypeListKey, signatureHasRestParameter } from "../internal/checker/checker/state.js";
import { Checker_isOptionalParameter } from "../internal/checker/utilities.js";
import { IsTupleType } from "../internal/checker/exports.js";
import { TypeMapper_Kind, TypeMapper_Map, TypeMapperKindArray, TypeMapperKindSimple } from "../internal/checker/mapper.js";
import { admitNativeChecker } from "../internal/checker/resource-admission.js";
import { SignatureFlagsCallChainFlags, Type_AsObjectType, Type_AsTypeReference, Type_Target, Type_Types, TypeFlagsTypeParameter, TypeFlagsUnion } from "../internal/checker/types.js";
import { LinkStore_TryGet } from "../internal/core/linkstore.js";
function completedFormalDeclaration(checker, signature, original, ordinal) {
    const owner = originalSignatureDeclaration(checker, original);
    if (owner === undefined || signature.declaration !== owner || !IsFunctionLike(owner))
        return undefined;
    const parameters = Node_Parameters(owner);
    if (parameters.length !== signature.parameters.length || parameters.length !== original.parameters.length || ordinal >= parameters.length)
        return undefined;
    admitNativeChecker(checker, "work");
    const declaration = parameters[ordinal];
    return declaration?.Parent === owner ? declaration : undefined;
}
export function readCompletedTupleFormal(checker, signature, ordinal, selected) {
    admitNativeChecker(checker, "work");
    const original = signature.target;
    const mapper = signature.mapper;
    if (signature.checkerId !== checker.id || original?.checkerId !== checker.id || mapper === undefined
        || signature.composite !== undefined || (signature.flags & SignatureFlagsCallChainFlags) !== 0
        || ordinal >= signature.minArgumentCount || ordinal >= original.minArgumentCount
        || selected.checker !== checker || selected.alias !== undefined || !IsTupleType(selected)
        || signatureHasRestParameter(signature) && ordinal === signature.parameters.length - 1
        || signatureHasRestParameter(original) && ordinal === original.parameters.length - 1)
        return undefined;
    const declaration = completedFormalDeclaration(checker, signature, original, ordinal);
    if (declaration === undefined)
        return undefined;
    const originalSymbol = original.parameters[ordinal];
    const selectedSymbol = signature.parameters[ordinal];
    if (originalSymbol === undefined || selectedSymbol === undefined
        || Node_Symbol(declaration) !== originalSymbol || selectedSymbol.ValueDeclaration !== declaration
        || (selectedSymbol.CheckFlags & CheckFlagsInstantiated) === 0 || Checker_isOptionalParameter(checker, declaration))
        return undefined;
    const selectedLinks = LinkStore_TryGet(checker.valueSymbolLinks, selectedSymbol);
    const binder = LinkStore_TryGet(checker.valueSymbolLinks, originalSymbol)?.resolvedType;
    if (selectedLinks?.target !== originalSymbol || selectedLinks.resolvedType !== selected || selectedLinks.mapper !== mapper
        || binder === undefined || binder.checker !== checker || (binder.flags & TypeFlagsTypeParameter) === 0)
        return undefined;
    const annotation = Node_Type(declaration);
    const syntax = AsTypeReferenceNode(annotation);
    const written = syntax?.TypeName;
    if (annotation === undefined || syntax === undefined || written?.Kind !== KindIdentifier || syntax.TypeArguments !== undefined
        || completedAnnotationSource(checker, annotation, binder) !== annotation)
        return undefined;
    const group = binder.symbol?.Declarations;
    if (group === undefined || group.length < 2)
        return undefined;
    for (let position = 0; position < group.length; ++position) {
        admitNativeChecker(checker, "work");
        if (group[position]?.Kind !== KindTypeParameter)
            return undefined;
    }
    admitNativeChecker(checker, "work");
    if (LinkStore_TryGet(checker.symbolNodeLinks, annotation)?.resolvedSymbol !== binder.symbol)
        return undefined;
    const kind = TypeMapper_Kind(mapper);
    if (kind !== TypeMapperKindArray && kind !== TypeMapperKindSimple || TypeMapper_Map(mapper, binder) !== selected)
        return undefined;
    admitNativeChecker(checker, "retained");
    return Object.freeze({ original, declaration, binder, selected });
}
function completedTupleImage(checker, tuple, mapper) {
    if (tuple.alias !== undefined || !IsTupleType(tuple))
        return undefined;
    const reference = Type_AsTypeReference(tuple);
    const inputs = reference?.resolvedTypeArguments;
    const target = Type_Target(tuple);
    if (inputs === undefined || target === undefined)
        return undefined;
    let mapped = null;
    for (let ordinal = 0; ordinal < inputs.length; ordinal += 1) {
        admitNativeChecker(checker, "work");
        const source = inputs[ordinal];
        if (source === undefined)
            return undefined;
        const selected = TypeMapper_Map(mapper, source);
        if (selected?.checker !== checker)
            return undefined;
        if (selected !== source && mapped === null) {
            admitNativeChecker(checker, "work", ordinal);
            admitNativeChecker(checker, "retained", ordinal + 1);
            mapped = [];
            for (let earlier = 0; earlier < ordinal; earlier += 1) {
                const retained = inputs[earlier];
                if (retained === undefined)
                    return undefined;
                mapped.push(retained);
            }
        }
        if (mapped !== null) {
            admitNativeChecker(checker, "retained");
            mapped.push(selected);
        }
    }
    if (mapped === null)
        return tuple;
    admitNativeChecker(checker, "work", mapped.length + 1);
    return Type_AsObjectType(target)?.instantiations.get(getTypeListKey(mapped));
}
export function readCompletedRestTupleUnion(checker, signature, ordinal, selected) {
    admitNativeChecker(checker, "work");
    const original = signature.target;
    const mapper = signature.mapper;
    if (signature.checkerId !== checker.id || original?.checkerId !== checker.id || mapper === undefined
        || signature.composite !== undefined || (signature.flags & SignatureFlagsCallChainFlags) !== 0
        || selected.checker !== checker || selected.alias !== undefined || (selected.flags & TypeFlagsUnion) === 0
        || !signatureHasRestParameter(signature) || !signatureHasRestParameter(original)
        || ordinal !== signature.parameters.length - 1 || ordinal !== original.parameters.length - 1)
        return undefined;
    const mapperKind = TypeMapper_Kind(mapper);
    if (mapperKind !== TypeMapperKindArray && mapperKind !== TypeMapperKindSimple)
        return undefined;
    const declaration = completedFormalDeclaration(checker, signature, original, ordinal);
    if (declaration?.Kind !== KindParameter)
        return undefined;
    const syntax = AsParameterDeclaration(declaration);
    const annotation = syntax?.Type;
    const written = annotation?.Kind === KindUnionType ? AsUnionTypeNode(annotation)?.Types?.Nodes : undefined;
    const originalSymbol = original.parameters[ordinal];
    const selectedSymbol = signature.parameters[ordinal];
    if (syntax?.DotDotDotToken === undefined || syntax.QuestionToken !== undefined || syntax.Initializer !== undefined
        || written === undefined || written.length < 2 || originalSymbol === undefined || selectedSymbol === undefined
        || Node_Symbol(declaration) !== originalSymbol || selectedSymbol.ValueDeclaration !== declaration
        || (selectedSymbol.CheckFlags & CheckFlagsInstantiated) === 0)
        return undefined;
    const selectedLinks = LinkStore_TryGet(checker.valueSymbolLinks, selectedSymbol);
    const originalType = LinkStore_TryGet(checker.valueSymbolLinks, originalSymbol)?.resolvedType;
    if (selectedLinks?.target !== originalSymbol || selectedLinks.resolvedType !== selected || selectedLinks.mapper !== mapper
        || originalType?.checker !== checker || originalType.alias !== undefined || (originalType.flags & TypeFlagsUnion) === 0
        || completedAnnotationSource(checker, annotation, originalType) !== annotation)
        return undefined;
    const prior = Type_Types(originalType);
    const actual = Type_Types(selected);
    if (prior.length !== written.length || actual.length !== written.length)
        return undefined;
    admitNativeChecker(checker, "retained", 3);
    const unopened = new Set();
    const ordinals = new Map();
    const arms = [];
    for (let position = 0; position < written.length; position += 1) {
        admitNativeChecker(checker, "work");
        const source = prior[position];
        const result = actual[position];
        if (source === undefined || result === undefined || unopened.has(source) || ordinals.has(result))
            return undefined;
        admitNativeChecker(checker, "retained", 2);
        unopened.add(source);
        ordinals.set(result, position);
    }
    for (let position = 0; position < written.length; position += 1) {
        admitNativeChecker(checker, "work");
        const arm = written[position];
        const source = arm === undefined ? undefined : LinkStore_TryGet(checker.typeNodeLinks, arm)?.resolvedType;
        if (arm === undefined || !IsTupleTypeNode(arm) || source === undefined || !unopened.delete(source)
            || completedAnnotationSource(checker, arm, source) !== arm)
            return undefined;
        const result = completedTupleImage(checker, source, mapper);
        if (result === undefined)
            return undefined;
        const selectedOrdinal = ordinals.get(result);
        if (selectedOrdinal === undefined)
            return undefined;
        admitNativeChecker(checker, "retained", 2);
        arms[selectedOrdinal] = Object.freeze({ annotation: arm, original: source, selected: result });
        ordinals.delete(result);
    }
    if (ordinals.size !== 0)
        return undefined;
    admitNativeChecker(checker, "retained");
    return Object.freeze({ original, declaration, selected, arms: Object.freeze(arms) });
}
//# sourceMappingURL=signature-formal-evidence.js.map