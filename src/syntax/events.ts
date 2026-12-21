import type { UpdateToken } from "../model/token.js";
import { type BinaryOperator, comparison, type NumericOperator } from "../model/operators.js";
import type { Span } from "../model/span.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";

export type BuiltinForm = "SelfType" | "VoidType" | "BooleanType" | "StringType" | "NeverType" | "NullType" | "UndefinedType";
export type InfixForm = BinaryOperator | "Coalesce" | "LogicalAnd" | "LogicalOr" | "StrictEqual" | "StrictNotEqual";
export type ExpressionForm = "Await" | "Arrow" | "Construct" | "Call" | "Index" | "GroupedExpression" | "LogicalNot" | "Complement" | "UnaryPlus" | "UnaryMinus" | "Conditional" | InfixForm;
type LeafForm = "IntegerArgument" | "Magnitude" | "TrueArgument" | "FalseArgument" | "Static" | "Private" | "Public" | "Readonly" | "This" | "IntegerLiteral" | "FloatLiteral" | "TrueLiteral" | "FalseLiteral" | "NullLiteral";
export type ModuleForm = "Import" | "TypeImport" | "ExportList" | "TypeExport";
type EnclosingForm = "Try" | "Catch" | "Finally" | "CatchParameter" | "Using" | "Throw" | "Yield"
    | "ArrowParameter" | "NegativeArgument" | "ModuleConstant" | "While" | "For" | "ForUpdate" | "Break" | "Continue" | "OperatorKey" | "Interface" | "Requirement" | "If" | "Implements" | UpdateToken | "Let" | "Const" | "UninitializedLet" | "Method" | "StaticMethod" | "ReceiverParameter" | "Assign" | "Member" | "Field" | "Constructor" | "ConstructorTarget" | "Decorator" | "Class" | ModuleForm | "Link" | "TypeLink" | ExpressionForm | "Return" | "ExpressionStatement" | "Block" | "Function" | "ExternalFunction" | "Parameter" | "GroupedType" | "UnionType"
    | "OriginMap" | "OriginField" | "FunctionType" | "SignatureInput" | "TypeAlias" | "TypeApplication" | "TypeArguments" | "TypeParameters" | "TypeParameter";
type NameForm = "OperatorBase" | "ReceiverName" | "MemberName" | "ConstructorName" | "DecoratorName" | "LinkName" | "BindingName" | "TypeName" | "TypeHead" | "ValueName";
export type Form = EnclosingForm | NameForm | BuiltinForm | LeafForm | "StringLiteral" | "ModulePath";

export function numericOperator(kind: Form | "Module"): NumericOperator | null {
    switch (kind) {
        case "UnaryPlus": return "Positive";
        case "UnaryMinus": return "Negate";
        case "Complement":
        case "Add":
        case "Subtract":
        case "Multiply":
        case "Divide":
        case "Remainder":
        case "BitOr":
        case "BitXor":
        case "BitAnd":
        case "ShiftLeft":
        case "ShiftRight":
        case "Less":
        case "LessEqual":
        case "Greater":
        case "GreaterEqual": return kind;
        default: return null;
    }
}

export function numericSyntax(kind: Form | "Module"): boolean {
    if (kind === "IntegerLiteral" || kind === "FloatLiteral" || kind === "GroupedExpression") return true;
    const operation = numericOperator(kind);
    return operation !== null && !comparison(operation);
}

export class Completion implements ImplicitlyCopyable {
    readonly form: Form;
    readonly span: Span;
    readonly width: uint32;
    readonly literalOnly: boolean;

    constructor(form: Form, span: Span, width: uint32, literalOnly: boolean) {
        this.literalOnly = literalOnly;
        this.form = form;
        this.span = span;
        this.width = width;
    }
}

export class Completions {
    private events = new List<Completion>();
    private decoded = new List<string | null>();

    count(): uint32 { return this.events.count(); }
    at(position: uint32): Completion { return this.events.at(position); }

    text(this: mut<Completions>, form: NameForm | "StringLiteral" | "ModulePath", span: Span, decoded: string | null): void {
        this.decoded.append(decoded);
        this.events.append(new Completion(form, span, 1, false));
    }

    decodedText(position: uint32): string | null { return this.decoded.at(position); }

    textCount(): uint32 { return this.decoded.count(); }

    discard(this: mut<Completions>, first: uint32, text: uint32): void {
        while (this.events.count() > first) this.events.pop();
        while (this.decoded.count() > text) this.decoded.pop();
    }

    leaf(this: mut<Completions>, form: BuiltinForm | LeafForm, span: Span): void {
        this.events.append(new Completion(form, span, 1, numericSyntax(form)));
    }

    close(this: mut<Completions>, form: EnclosingForm, span: Span, first: uint32): void {
        const end = this.count();
        if (first > end || (first === end && form !== "Return" && form !== "Break" && form !== "Continue"
            && form !== "Block" && form !== "OriginMap")) throw new Error("Missing child");
        let literalOnly = numericSyntax(form);
        let cursor = end;
        while (literalOnly && cursor > first) {
            const child = this.events.at(cursor - 1);
            literalOnly = child.literalOnly;
            cursor -= child.width;
        }
        this.events.append(new Completion(form, span, end - first + 1, literalOnly));
    }
}
