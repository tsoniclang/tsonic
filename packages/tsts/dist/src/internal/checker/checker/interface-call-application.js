import { KindCallSignature, KindInterfaceDeclaration, KindMethodSignature } from "../../ast/generated/kinds.js";
import { Node_TypeParameters } from "../../ast/ast.js";
import { LinkStore_TryGet } from "../../core/linkstore.js";
import { admitNativeChecker } from "../resource-admission.js";
import { Checker_getSymbolOfDeclaration } from "./symbols.js";
export function interfaceCallOccurrence(checker, application, declarationSignature, memberSignature, reserveSlot) {
    const declaration = declarationSignature.declaration;
    const fragment = declaration?.Parent;
    if ((declaration?.Kind !== KindCallSignature && declaration?.Kind !== KindMethodSignature) ||
        fragment?.Kind !== KindInterfaceDeclaration)
        return undefined;
    const { owner, parameters, arguments: arguments_ } = application;
    const selfParameter = owner.thisType;
    const localOffset = owner.outerTypeParameterCount;
    const selfPosition = parameters.length - 1;
    const ordinaryCount = selfParameter === undefined ? parameters.length : selfPosition;
    const localCount = ordinaryCount - localOffset;
    if (localCount < 0 || arguments_.length !== parameters.length)
        return undefined;
    const authored = Node_TypeParameters(fragment) ?? [];
    if (authored.length !== localCount)
        return undefined;
    let self;
    if (selfParameter !== undefined || declarationSignature.thisParameter === undefined) {
        admitNativeChecker(checker, "work");
        if (selfParameter === undefined)
            self = application.application;
        else if (parameters[selfPosition] === selfParameter)
            self = arguments_[selfPosition];
        if (self === undefined || self === checker.errorType)
            return undefined;
    }
    admitNativeChecker(checker, "retained");
    const typeArguments = [];
    for (let position = 0; position < ordinaryCount; position++) {
        admitNativeChecker(checker, "work");
        const typeParameter = parameters[position];
        const symbol = typeParameter?.symbol;
        const argument = arguments_[position];
        if (typeParameter === undefined || symbol === undefined || argument === undefined || argument === checker.errorType)
            return undefined;
        const scope = position < localOffset ? "outer" : "local";
        const declarations = scope === "outer" ? symbol.Declarations : undefined;
        const parameterDeclaration = scope === "local" ? authored[position - localOffset]
            : declarations?.length === 1 ? declarations[0] : undefined;
        if (parameterDeclaration === undefined || Checker_getSymbolOfDeclaration(checker, parameterDeclaration) !== symbol)
            return undefined;
        admitNativeChecker(checker, "retained", 2);
        typeArguments.push({ scope, declaration: parameterDeclaration, typeParameter, argument });
    }
    reserveSlot?.();
    admitNativeChecker(checker, "retained");
    return { kind: "selected-interface", declarationSignature, memberSignature, fragment,
        target: application.target, application: application.application, typeArguments, self };
}
export function selectedMethodOccurrence(checker, application, memberSignature) {
    admitNativeChecker(checker, "work");
    const declaration = memberSignature.declaration;
    const fragment = declaration?.Parent;
    if (declaration?.Kind !== KindMethodSignature || fragment?.Kind !== KindInterfaceDeclaration ||
        Checker_getSymbolOfDeclaration(checker, fragment) !== application.target.symbol)
        return undefined;
    const links = LinkStore_TryGet(checker.signatureLinks, declaration);
    const original = links?.resolvedSignature;
    return original !== undefined && (memberSignature === original || memberSignature.target === original)
        ? interfaceCallOccurrence(checker, application, original, memberSignature)
        : undefined;
}
//# sourceMappingURL=interface-call-application.js.map