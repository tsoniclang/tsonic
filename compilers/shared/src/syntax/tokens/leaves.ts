import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";
import type { NodeKind } from "../../platform/vocabulary.js";

class NameRole implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) {
        this.label = label;
    }
    same(other: NameRole): boolean {
        return this.label === other.label;
    }
}

export type { NameRole };

export const operatorBaseName = new NameRole("OperatorBase");
export const receiverNameRole = new NameRole("ReceiverName");
export const memberNameRole = new NameRole("MemberName");
export const constructorNameRole = new NameRole("ConstructorName");
export const decoratorNameRole = new NameRole("DecoratorName");
export const linkNameRole = new NameRole("LinkName");
export const bindingNameRole = new NameRole("BindingName");
export const typeNameRole = new NameRole("TypeName");
export const typeHeadName = new NameRole("TypeHead");
export const valueNameRole = new NameRole("ValueName");

class Primitive implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) {
        this.label = label;
    }
    same(other: Primitive): boolean {
        return this.label === other.label;
    }
}

export type { Primitive };

export const primitiveSelfType = new Primitive("SelfType");
export const primitiveVoidType = new Primitive("VoidType");
export const primitiveBooleanType = new Primitive("BooleanType");
export const primitiveStringType = new Primitive("StringType");
export const primitiveNeverType = new Primitive("NeverType");
export const primitiveNullType = new Primitive("NullType");

class StaticAtom implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) {
        this.label = label;
    }
    same(other: StaticAtom): boolean {
        return this.label === other.label;
    }
}

export type { StaticAtom };

export const staticIntegerArgument = new StaticAtom("IntegerArgument");
export const staticMagnitude = new StaticAtom("Magnitude");
// The missing number of `T[]`.
export const openExtent = new StaticAtom("OpenExtent");
export const staticTrueArgument = new StaticAtom("TrueArgument");
export const staticFalseArgument = new StaticAtom("FalseArgument");

class Modifier implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) {
        this.label = label;
    }
}

export type { Modifier };

export const modifierStatic = new Modifier("Static");
export const modifierPrivate = new Modifier("Private");
export const modifierPublic = new Modifier("Public");
export const modifierReadonly = new Modifier("Readonly");

class Literal implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) {
        this.label = label;
    }
    same(other: Literal): boolean {
        return this.label === other.label;
    }
}

export type { Literal };

export const literalThis = new Literal("This");
export const integerLiteral = new Literal("IntegerLiteral");
// The 1 of `n++`. Its place is the operator.
export const stepLiteral = new Literal("StepLiteral");
export const floatLiteral = new Literal("FloatLiteral");
export const trueLiteral = new Literal("TrueLiteral");
export const falseLiteral = new Literal("FalseLiteral");
export const nullLiteral = new Literal("NullLiteral");

export class LoopExit implements ImplicitlyCopyable {
    readonly label: NodeKind;
    readonly breaking: boolean;
    // The number of loops that it passes on its way out.
    readonly loops: uint32;
    // Whether it names the loop.
    readonly named: boolean;

    constructor(breaking: boolean, loops: uint32, named: boolean) {
        this.label = breaking ? "Break" : "Continue";
        this.breaking = breaking;
        this.loops = loops;
        this.named = named;
    }
}

export class CaseLabel implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) {
        this.label = label;
    }
    same(other: CaseLabel): boolean {
        return this.label === other.label;
    }
}

export const caseAbsent = new CaseLabel("AbsentCase");
export const caseOther = new CaseLabel("DefaultCase");
