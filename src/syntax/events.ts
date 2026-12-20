import type { UpdateToken } from "../model/token.js";
import type { BinaryOperator } from "../model/operators.js";
import type { Span } from "../model/span.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";

export type BuiltinForm = "SelfType" | "VoidType" | "BooleanType" | "StringType" | "NeverType" | "NullType" | "UndefinedType";
export type InfixForm = BinaryOperator | "Coalesce" | "LogicalAnd" | "LogicalOr" | "StrictEqual" | "StrictNotEqual";
export type ExpressionForm = "Construct" | "Call" | "GroupedExpression" | "LogicalNot" | "Complement" | "UnaryPlus" | "UnaryMinus" | "Conditional" | InfixForm;
type LeafForm = "ArityLiteral" | "Static" | "Private" | "Public" | "Readonly" | "This" | "IntegerLiteral" | "FloatLiteral" | "TrueLiteral" | "FalseLiteral" | "NullLiteral";
export type ModuleForm = "Import" | "TypeImport" | "ExportList" | "TypeExport";
type EnclosingForm = "Interface" | "Requirement" | "If" | "Implements" | UpdateToken | "Let" | "Const" | "UninitializedLet" | "Method" | "StaticMethod" | "ReceiverParameter" | "Assign" | "Member" | "Field" | "Constructor" | "ConstructorTarget" | "Decorator" | "Class" | ModuleForm | "Link" | "TypeLink" | ExpressionForm | "Return" | "ExpressionStatement" | "Block" | "Function" | "Parameter" | "GroupedType" | "UnionType"
    | "FunctionType" | "SignatureInput" | "TypeAlias" | "TypeApplication" | "TypeArguments" | "TypeParameters" | "TypeParameter";
type NameForm = "ReceiverName" | "MemberName" | "ConstructorName" | "DecoratorName" | "LinkName" | "BindingName" | "TypeName" | "TypeHead" | "ValueName";
export type Form = EnclosingForm | NameForm | BuiltinForm | LeafForm | "StringLiteral" | "ModulePath";

export class Completion implements ImplicitlyCopyable {
    readonly form: Form;
    readonly span: Span;
    readonly width: uint32;

    constructor(form: Form, span: Span, width: uint32) {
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
        this.events.append(new Completion(form, span, 1));
    }

    decodedText(position: uint32): string | null { return this.decoded.at(position); }

    textCount(): uint32 { return this.decoded.count(); }

    discard(this: mut<Completions>, first: uint32, text: uint32): void {
        while (this.events.count() > first) this.events.pop();
        while (this.decoded.count() > text) this.decoded.pop();
    }

    leaf(this: mut<Completions>, form: BuiltinForm | LeafForm, span: Span): void {
        this.events.append(new Completion(form, span, 1));
    }

    close(this: mut<Completions>, form: EnclosingForm, span: Span, first: uint32): void {
        const end = this.count();
        if (first > end || (first === end && form !== "Return" && form !== "Block")) throw new Error("Missing child");
        this.events.append(new Completion(form, span, end - first + 1));
    }
}
