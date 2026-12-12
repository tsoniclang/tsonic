import { Node_Name } from "../../ast/spine.js";
import { CheckModeNormal } from "./state.js";
import { SignatureFlagsCallChainFlags } from "../types.js";
import { Node_Expression, Node_Symbol, Node_Type } from "../../ast/ast.js";
import { AsTypeOperatorNode } from "../../ast/generated/casts.js";
import { NodeFlagsOptionalChain, SymbolFlagsOptional, SymbolFlagsProperty, SymbolFlagsTransient } from "../../ast/generated/flags.js";
import { KindCallExpression, KindIdentifier, KindNewExpression, KindNonNullExpression, KindParenthesizedExpression, KindParenthesizedType, KindReadonlyKeyword, KindShorthandPropertyAssignment, KindTypeOperator } from "../../ast/generated/kinds.js";
import { IsExpressionNode, IsPartOfTypeNode } from "../../ast/utilities.js";
import { IsConstructorDeclaration, IsPropertySignatureDeclaration } from "../../ast/generated/predicates.js";
import { LinkStore_Get, LinkStore_TryGet } from "../../core/linkstore.js";
import { isSourceModuleBinding, retainedAliasFailure } from "./symbols.js";
import { admitNativeChecker } from "../resource-admission.js";
export class DeclaredIndexReadSource {
    annotation;
    receiver;
    index;
    result;
    kind = "declared-index-read";
    #declaration;
    constructor(annotation, receiver, index, declaration, result) {
        this.annotation = annotation;
        this.receiver = receiver;
        this.index = index;
        this.result = result;
        this.#declaration = declaration;
        Object.freeze(this);
    }
    get declaration() {
        return this.#declaration;
    }
    static retain(annotation, receiver, index, declaration, result) {
        return new DeclaredIndexReadSource(annotation, receiver, index, declaration, result);
    }
    static owns(value) {
        return #declaration in value;
    }
}
export function hasDeclaredIndexReadEvidence(value) {
    return typeof value === "object" && value !== null && DeclaredIndexReadSource.owns(value);
}
function admittedCause(cause, admits) {
    return cause !== undefined && admits?.(cause) !== false ? cause : undefined;
}
function withCause(type, cause) {
    return { type, causes: cause === undefined ? [] : [cause] };
}
export function sourceTypeAnswer(checker, node, type, admits) {
    if (checker === undefined || node === undefined || type === undefined)
        return undefined;
    return readSourceTypeAnswer(checker, node, type, admits, false);
}
function isSourceValueUse(node) {
    const parent = node.Parent;
    return IsExpressionNode(node)
        || parent?.Kind === KindShorthandPropertyAssignment && Node_Name(parent) === node;
}
export function borrowedSourceTypeAnswer(checker, anchor, type, admits) {
    admitNativeChecker(checker, "work");
    if (isSourceModuleBinding(anchor)) {
        const symbol = Node_Symbol(anchor);
        return withCause(type, symbol === undefined ? undefined : admittedCause(retainedAliasFailure(checker, anchor, symbol, true), admits));
    }
    const errorExpression = type === checker.errorType && isSourceValueUse(anchor) && !IsPartOfTypeNode(anchor);
    return readSourceTypeAnswer(checker, anchor, type, admits, !errorExpression);
}
function retainErrorSource(checker, result, type, source) {
    if (source === undefined)
        return;
    const links = LinkStore_Get(checker.typeNodeLinks, result);
    if (links.resolutionFailure !== undefined || links.grammarFailure !== undefined || links.declarationFailure !== undefined)
        return;
    links.resolvedType = type;
    links.resolvedTypeSource = source;
}
export function retainFailedPropertySource(checker, result, mode, type, property) {
    if (mode !== CheckModeNormal || checker.flowLoopStack.length !== 0)
        return;
    const declaration = property?.ValueDeclaration;
    if (declaration !== undefined && IsPropertySignatureDeclaration(declaration)
        && property?.Declarations?.length === 1 && property.Declarations[0] === declaration && Node_Symbol(declaration) === property)
        retainErrorSource(checker, result, type, Node_Type(declaration));
}
export function retainFailedReceiverSource(checker, result, mode, type, operand, operandType) {
    if (mode === CheckModeNormal && checker.flowLoopStack.length === 0)
        retainErrorSource(checker, result, type, errorOperandSource(checker, operand, operandType));
}
function errorOperandSource(checker, operand, type = checker.errorType) {
    const answer = sourceTypeAnswer(checker, operand, type);
    if (answer === undefined)
        return undefined;
    const source = answer.borrowedFrom;
    if (source !== undefined)
        return "Kind" in source ? source : operand;
    return answer.causes.length === 0 ? undefined : operand;
}
export function retainDirectErrorSource(checker, result, cause) {
    const links = LinkStore_Get(checker.typeNodeLinks, result);
    links.resolvedType = checker.errorType;
    links.resolutionFailure = cause;
}
export function retainHeritageFailure(checker, operand, cause) {
    if (cause === undefined)
        return;
    admitNativeChecker(checker, "retained");
    const links = LinkStore_Get(checker.typeNodeLinks, operand);
    links.declarationFailure = cause;
    delete links.resolvedTypeSource;
}
export function completedInvocationErrorAnswer(checker, node, admits) {
    if (node?.Kind !== KindCallExpression && node?.Kind !== KindNewExpression)
        return undefined;
    const retained = LinkStore_TryGet(checker.typeNodeLinks, node);
    const error = checker.errorType;
    if (node.Kind === KindNewExpression && retained?.declarationFailure !== undefined && error !== undefined)
        return withCause(error, admittedCause(retained.declarationFailure, admits));
    if (retained === undefined || retained.resolvedType === undefined || retained.resolvedType !== checker.errorType
        || retained.resolutionFailure === undefined
        || retained.declarationFailure !== undefined || retained.grammarFailure !== undefined)
        return undefined;
    return withCause(retained.resolvedType, admittedCause(retained.resolutionFailure, admits));
}
export function retainErrorOperandSource(checker, result, mode, left, right) {
    if (result === undefined || mode !== CheckModeNormal || checker.flowLoopStack.length !== 0 || left === undefined && right === undefined)
        return;
    const first = errorOperandSource(checker, left);
    const second = errorOperandSource(checker, right);
    const source = first === undefined || second === undefined || first === second
        ? first ?? second : [first, second];
    retainErrorSource(checker, result, checker.errorType, source);
}
function completedTypeSource(retained) {
    const source = retained.resolvedTypeSource;
    if (source === undefined || "Kind" in source || "length" in source || "kind" in source)
        return source;
    if (source.declaredType !== undefined && source.declaredType === retained.resolvedType)
        return source.declaredSource;
    return undefined;
}
function isCompletedSourceType(checker, node, type) {
    if (node === undefined || type === undefined || type === checker.errorType)
        return false;
    const links = LinkStore_TryGet(checker.typeNodeLinks, node);
    return links?.resolvedType === type && links.resolutionFailure === undefined
        && links.grammarFailure === undefined && links.declarationFailure === undefined;
}
export function directPropertyAnnotation(checker, property, type) {
    if (type === checker.errorType || (property.Flags & (SymbolFlagsProperty | SymbolFlagsTransient)) !== SymbolFlagsProperty)
        return undefined;
    const declaration = property.ValueDeclaration;
    if (declaration === undefined || !IsPropertySignatureDeclaration(declaration) || property.Declarations?.length !== 1
        || property.Declarations[0] !== declaration || Node_Symbol(declaration) !== property)
        return undefined;
    return Node_Type(declaration);
}
export function completedRequiredPropertySource(checker, property, type) {
    return (property.Flags & SymbolFlagsOptional) !== 0 ? undefined : completedAnnotationSource(checker, directPropertyAnnotation(checker, property, type), type);
}
export function completedRequiredPropertyAnnotation(checker, property, type) {
    const annotation = (property.Flags & SymbolFlagsOptional) !== 0 ? undefined : directPropertyAnnotation(checker, property, type);
    return isCompletedSourceType(checker, unparenthesizedTypeSource(checker, annotation), type) ? annotation : undefined;
}
export function completedAnnotationSource(checker, annotation, type) {
    const source = directTypeSource(checker, annotation, type);
    return isCompletedSourceType(checker, source, type) ? source : undefined;
}
export function originalSignatureDeclaration(checker, signature) {
    const declaration = signature.declaration;
    return declaration !== undefined && signature.target === undefined && signature.mapper === undefined
        && signature.composite === undefined && (signature.flags & SignatureFlagsCallChainFlags) === 0
        && LinkStore_TryGet(checker.signatureLinks, declaration)?.resolvedSignature === signature ? declaration : undefined;
}
export function signatureReturnAnswer(checker, signature, type, admits) {
    if (checker === undefined || signature === undefined || type === undefined)
        return undefined;
    const declaration = originalSignatureDeclaration(checker, signature);
    const annotation = declaration !== undefined && !IsConstructorDeclaration(declaration) ? Node_Type(declaration) : undefined;
    if (annotation === undefined)
        return withCause(type);
    const answer = readSourceTypeAnswer(checker, annotation, type, admits, false);
    const typeSource = completedAnnotationSource(checker, annotation, type);
    return typeSource !== undefined && answer.causes.length === 0 ? { ...answer, typeSource } : answer;
}
function unparenthesizedTypeSource(checker, node) {
    while (node?.Kind === KindParenthesizedType) {
        admitNativeChecker(checker, "work");
        node = Node_Type(node);
    }
    return node;
}
export function directTypeSource(checker, annotation, type) {
    const node = unparenthesizedTypeSource(checker, annotation);
    if (node === undefined)
        return undefined;
    const retained = LinkStore_TryGet(checker.typeNodeLinks, node);
    const source = retained?.resolvedType === type && retained.resolutionFailure === undefined && retained.grammarFailure === undefined
        && retained.declarationFailure === undefined ? completedTypeSource(retained) : undefined;
    return source !== undefined && "Kind" in source ? source : node;
}
function hasTransparentErrorOperand(node) {
    return node.Kind === KindParenthesizedExpression
        || node.Kind === KindNonNullExpression && (node.Flags & NodeFlagsOptionalChain) === 0;
}
function readSourceTypeAnswer(checker, node, type, admits, borrowed) {
    let current = node;
    let mayBorrow = true;
    while (current !== undefined) {
        admitNativeChecker(checker, "work");
        const retained = LinkStore_TryGet(checker.typeNodeLinks, current);
        if (retained?.declarationFailure !== undefined) {
            const cause = admittedCause(retained.declarationFailure, admits);
            if (cause !== undefined)
                return withCause(type, cause);
            mayBorrow = false;
        }
        const completed = borrowed || retained?.resolvedType === type;
        if (completed && retained !== undefined) {
            const cause = admittedCause(retained.resolutionFailure, admits) ?? admittedCause(retained.grammarFailure, admits);
            if (cause !== undefined)
                return withCause(type, cause);
            const source = mayBorrow && retained.resolvedType !== undefined ? completedTypeSource(retained) : undefined;
            const successful = type !== checker.errorType && retained.resolvedType !== checker.errorType && mayBorrow && retained.resolutionFailure === undefined
                && retained.grammarFailure === undefined && retained.declarationFailure === undefined;
            if (source !== undefined && "kind" in source) {
                if (!successful || source.annotation !== current)
                    return withCause(type);
                if (source.kind === "declared-index-read") {
                    admitNativeChecker(checker, "work");
                    if (source.result !== type)
                        return withCause(type);
                }
                return { type, causes: [], indexedRead: source };
            }
            if (source !== undefined)
                return successful && "Kind" in source && isCompletedSourceType(checker, source, retained.resolvedType)
                    ? { type, causes: [], borrowedFrom: source, typeSource: source }
                    : { type, causes: [], borrowedFrom: source };
            if (successful && !borrowed && current !== node && node.Kind === KindParenthesizedType)
                return { type, causes: [], typeSource: current };
        }
        if (!borrowed && type === checker.errorType && hasTransparentErrorOperand(current)) {
            current = Node_Expression(current);
            continue;
        }
        if (current.Kind !== KindParenthesizedType &&
            !(completed && current.Kind === KindTypeOperator && AsTypeOperatorNode(current)?.Operator === KindReadonlyKeyword))
            break;
        current = Node_Type(current);
    }
    if (!borrowed && type === checker.errorType && current?.Kind === KindIdentifier && current.Parent !== undefined
        && (node.Kind === KindIdentifier || hasTransparentErrorOperand(node))
        && !IsPartOfTypeNode(current) && isSourceValueUse(current)) {
        const name = LinkStore_TryGet(checker.symbolNodeLinks, current);
        if (name !== undefined && name.resolvedSymbol === checker.unknownSymbol)
            return withCause(type, admittedCause(name.resolutionFailure, admits));
        if (name?.resolvedSymbol !== undefined) {
            const alias = LinkStore_TryGet(checker.aliasSymbolLinks, name.resolvedSymbol);
            if (alias !== undefined && alias.aliasTarget === checker.unknownSymbol && alias.failedBindingSource !== undefined)
                return { type, causes: [], borrowedFrom: alias.failedBindingSource };
        }
    }
    return withCause(type);
}
//# sourceMappingURL=source-type-answers.js.map