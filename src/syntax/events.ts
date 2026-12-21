import type { AssignmentToken, ContainerForm, ProtectedForm, StatementProduction } from "../model/token.js";
import { type BinaryOperator, comparison, type NumericOperator } from "../model/operators.js";
import type { Span } from "../model/span.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";

export type BuiltinForm = "SelfType" | "VoidType" | "BooleanType" | "StringType" | "NeverType" | "NullType" | "UndefinedType";
export type InfixForm = BinaryOperator | "Coalesce" | "LogicalAnd" | "LogicalOr" | "StrictEqual" | "StrictNotEqual";
export type ExpressionForm = "Await" | "Arrow" | "Construct" | "Call" | "Index" | "GroupedExpression" | "LogicalNot" | "Complement" | "UnaryPlus" | "UnaryMinus" | "Conditional" | InfixForm;
type LeafForm = "IntegerArgument" | "Magnitude" | "TrueArgument" | "FalseArgument" | "Static" | "Private" | "Public" | "Readonly" | "This" | "IntegerLiteral" | "FloatLiteral" | "TrueLiteral" | "FalseLiteral" | "NullLiteral";
export type ModuleForm = "Import" | "TypeImport" | "ExportList" | "TypeExport";
export type LocalForm = "Let" | "Const" | "UninitializedLet";
export type StatementForm = StatementProduction | LocalForm | "ForUpdate" | "ModuleConstant";
export type CallableForm = "Function" | "ExternalFunction" | "Method" | "StaticMethod" | "Requirement";
type EnclosingForm = ProtectedForm | ContainerForm | StatementForm | AssignmentToken | CallableForm
    | "CatchParameter" | "ArrowParameter" | "NegativeArgument" | "OperatorKey" | "Interface" | "Implements"
    | "ReceiverParameter" | "Member" | "Field" | "Constructor" | "ConstructorTarget" | "Decorator" | "Class"
    | ModuleForm | "Link" | "TypeLink" | ExpressionForm | "Parameter" | "GroupedType" | "UnionType"
    | "OriginMap" | "OriginField" | "FunctionType" | "SignatureInput" | "TypeAlias" | "TypeApplication"
    | "TypeArguments" | "TypeParameters" | "TypeParameter";
type NameForm = "OperatorBase" | "ReceiverName" | "MemberName" | "ConstructorName" | "DecoratorName" | "LinkName" | "BindingName" | "TypeName" | "TypeHead" | "ValueName";
export type Form = EnclosingForm | NameForm | BuiltinForm | LeafForm | "StringLiteral" | "ModulePath";

export type NodeKind = "Module" | Form;

export function numericOperator(kind: NodeKind): NumericOperator | null {
    if (kind === "UnaryPlus") return "Positive";
    if (kind === "UnaryMinus") return "Negate";
    if (kind === "Complement" || kind === "Add" || kind === "Subtract" || kind === "Multiply" || kind === "Divide"
        || kind === "Remainder" || kind === "BitOr" || kind === "BitXor" || kind === "BitAnd" || kind === "ShiftLeft"
        || kind === "ShiftRight" || kind === "Less" || kind === "LessEqual" || kind === "Greater"
        || kind === "GreaterEqual") {
        return kind;
    }
    return null;
}

export function numericSyntax(kind: NodeKind): boolean {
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
    private events: List<Completion>;
    private decoded: List<string | null>;

    constructor() {
        this.events = createList<Completion>();
        this.decoded = createList<string | null>();
    }

    count(): uint32 { return rowCount(this.events); }
    at(position: uint32): Completion { return rowAt(this.events, position); }
    lastEnd(): uint32 { return this.at(this.count() - 1).span.end(); }

    text(this: mut<Completions>, form: NameForm | "StringLiteral" | "ModulePath", span: Span, decoded: string | null): void {
        appendRow(this.decoded, decoded);
        appendRow(this.events, new Completion(form, span, 1, false));
    }

    decodedText(position: uint32): string | null { return rowAt(this.decoded, position); }

    textCount(): uint32 { return rowCount(this.decoded); }

    discard(this: mut<Completions>, first: uint32, text: uint32): void {
        while (rowCount(this.events) > first) popRow(this.events);
        while (rowCount(this.decoded) > text) popRow(this.decoded);
    }

    leaf(this: mut<Completions>, form: BuiltinForm | LeafForm, span: Span): void {
        appendRow(this.events, new Completion(form, span, 1, numericSyntax(form)));
    }

    close(this: mut<Completions>, form: EnclosingForm, span: Span, first: uint32): void {
        const end = this.count();
        if (first > end || (first === end && form !== "Return" && form !== "Break" && form !== "Continue"
            && form !== "Block" && form !== "OriginMap")) throw new Error("Missing child");
        let literalOnly = numericSyntax(form);
        let cursor = end;
        while (literalOnly && cursor > first) {
            const child = rowAt(this.events, cursor - 1);
            literalOnly = child.literalOnly;
            cursor -= child.width;
        }
        appendRow(this.events, new Completion(form, span, end - first + 1, literalOnly));
    }
}
