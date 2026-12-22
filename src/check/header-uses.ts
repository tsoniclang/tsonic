import { type SyntaxForm, formConstructor, formDecorator, formFunction, formMethod, formPrivate, formPublic,
    formReadonly, formStatic, formStaticMethod } from "../syntax/legacy.js";
import { Error, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";

export class HeaderUse implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 44) throw new Error("Invalid header use");
        this.code = code;
    }

    ordinal(): uint32 { return this.code; }
    same(other: HeaderUse): boolean { return this.code === other.code; }

    specialized(): HeaderUse {
        if (this.same(headerConstructorTemplate)) return headerConstructor;
        if (this.same(headerMethodTemplate)) return headerMethod;
        if (this.same(headerStaticMethodTemplate)) return headerStaticMethod;
        if (this.same(headerFunctionTemplate)) return headerFunction;
        return this;
    }
}

export const headerMethod = new HeaderUse(0);
export const headerMethodTemplate = new HeaderUse(1);
export const headerStaticMethod = new HeaderUse(2);
export const headerStaticMethodTemplate = new HeaderUse(3);
export const headerConstructor = new HeaderUse(4);
export const headerConstructorTemplate = new HeaderUse(5);
export const headerFunction = new HeaderUse(6);
export const headerFunctionTemplate = new HeaderUse(7);
export const headerExternalFunction = new HeaderUse(8);
export const headerInterface = new HeaderUse(9);
export const headerRequirement = new HeaderUse(10);
export const headerField = new HeaderUse(11);
export const headerClass = new HeaderUse(12);
export const headerTypeAlias = new HeaderUse(13);
export const headerStaticArgument = new HeaderUse(14);
export const headerStaticBound = new HeaderUse(15);
export const headerMagnitude = new HeaderUse(16);
export const headerOperatorKey = new HeaderUse(17);
export const headerOperatorBase = new HeaderUse(18);
export const headerConstructorBound = new HeaderUse(19);
export const headerArityLiteral = new HeaderUse(20);
export const headerConstraintApplication = new HeaderUse(21);
export const headerTypeArguments = new HeaderUse(22);
export const headerImplements = new HeaderUse(23);
export const headerReceiverParameter = new HeaderUse(24);
export const headerReceiverName = new HeaderUse(25);
export const headerStatic = new HeaderUse(26);
export const headerPrivate = new HeaderUse(27);
export const headerPublic = new HeaderUse(28);
export const headerReadonly = new HeaderUse(29);
export const headerDecorator = new HeaderUse(30);
export const headerDecoratorName = new HeaderUse(31);
export const headerDefiningName = new HeaderUse(32);
export const headerParameter = new HeaderUse(33);
export const headerParameterName = new HeaderUse(34);
export const headerAnnotation = new HeaderUse(35);
export const headerBlock = new HeaderUse(36);
export const headerOriginTerm = new HeaderUse(37);
export const headerSignatureInput = new HeaderUse(38);
export const headerSignatureName = new HeaderUse(39);
export const headerTypeName = new HeaderUse(40);
export const headerTypeHead = new HeaderUse(41);
export const headerTypeParameters = new HeaderUse(42);
export const headerTypeParameter = new HeaderUse(43);
export const headerTypeParameterName = new HeaderUse(44);

export function callableUse(form: SyntaxForm, template: boolean): HeaderUse {
    if (form.same(formConstructor)) return template ? headerConstructorTemplate : headerConstructor;
    if (form.same(formMethod)) return template ? headerMethodTemplate : headerMethod;
    if (form.same(formStaticMethod)) return template ? headerStaticMethodTemplate : headerStaticMethod;
    if (form.same(formFunction)) return template ? headerFunctionTemplate : headerFunction;
    throw new Error("Missing callable definition");
}

export function modifierUse(form: SyntaxForm): HeaderUse {
    if (form.same(formDecorator)) return headerDecorator;
    if (form.same(formPrivate)) return headerPrivate;
    if (form.same(formPublic)) return headerPublic;
    if (form.same(formReadonly)) return headerReadonly;
    if (form.same(formStatic)) return headerStatic;
    throw new Error("Unexpected modifier");
}
