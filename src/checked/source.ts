import { type SyntaxForm, formAdd, formAmpAssign, formArrow, formArrowParameter, formAssign, formAwait,
    formBindingName, formBitAnd, formBitOr, formBitXor, formBlock, formBooleanType, formBreak, formCall, formCatch,
    formCatchParameter, formClass, formCoalesce, formComplement, formConditional, formConst, formConstruct,
    formConstructor, formConstructorName, formConstructorTarget, formContinue, formDecorator, formDecoratorName,
    formDivide, formExportList, formExpressionStatement, formExternalFunction, formFalseArgument, formFalseLiteral,
    formField, formFinally, formFloatLiteral, formFor, formForUpdate, formFunction, formFunctionType, formGreater,
    formGreaterEqual, formGroupedExpression, formGroupedType, formIf, formImplements, formImport, formIndex,
    formIntegerArgument, formIntegerLiteral, formInterface, formLess, formLessEqual, formLet, formLink,
    formLinkName, formLogicalAnd, formLogicalNot, formLogicalOr, formMagnitude, formMember, formMemberName,
    formMethod, formMinusAssign, formModule, formModuleConstant, formModulePath, formMultiply, formNegativeArgument,
    formNeverType, formNullLiteral, formNullType, formOperatorBase, formOperatorKey, formOriginField, formOriginMap,
    formParameter, formPercentAssign, formPipeAssign, formPlusAssign, formPrivate, formPublic, formReadonly,
    formReceiverName, formReceiverParameter, formRemainder, formRequirement, formReturn, formSelfType,
    formShiftLeft, formShiftLeftAssign, formShiftRight, formShiftRightAssign, formSignatureInput, formSlashAssign,
    formStarAssign, formStatic, formStaticMethod, formStrictEqual, formStrictNotEqual, formStringLiteral,
    formStringType, formSubtract, formThis, formThrow, formTrueArgument, formTrueLiteral, formTry, formTypeAlias,
    formTypeApplication, formTypeArguments, formTypeExport, formTypeHead, formTypeImport, formTypeLink,
    formTypeName, formTypeParameter, formTypeParameters, formUnaryMinus, formUnaryPlus, formUndefinedType,
    formUninitializedLet, formUnionType, formUsing, formValueName, formVoidType, formWhile, formXorAssign,
    formYield } from "../syntax/forms.js";
import { issueCredential } from "../platform/identity.js";
import { NodeId } from "../model/ids.js";
import type { ModuleKey } from "../model/project.js";
import { readSpan, type Span } from "../model/span.js";
import { Error, type borrow, type owned, type uint32 } from "../platform/core.js";
import type { SyntaxFile } from "../syntax/tree.js";
import type { ProgramData } from "./data.js";
import { type NodeRef, Read, ReferenceRange, validate } from "./references.js";

export type NodeKind = "Module" | "OperatorBase" | "ReceiverName" | "MemberName" | "ConstructorName" |
    "DecoratorName" | "LinkName" | "BindingName" | "TypeName" | "TypeHead" | "ValueName" | "StringLiteral" |
    "ModulePath" | "SelfType" | "VoidType" | "BooleanType" | "StringType" | "NeverType" | "NullType" |
    "UndefinedType" | "IntegerArgument" | "Magnitude" | "TrueArgument" | "FalseArgument" | "Static" | "Private" |
    "Public" | "Readonly" | "This" | "IntegerLiteral" | "FloatLiteral" | "TrueLiteral" | "FalseLiteral" |
    "NullLiteral" | "Try" | "Catch" | "Finally" | "Block" | "If" | "For" | "While" | "Break" | "Continue" |
    "Return" | "ExpressionStatement" | "Throw" | "Yield" | "Using" | "Let" | "Const" | "UninitializedLet" |
    "ForUpdate" | "ModuleConstant" | "Assign" | "PlusAssign" | "MinusAssign" | "StarAssign" | "SlashAssign" |
    "PercentAssign" | "XorAssign" | "AmpAssign" | "PipeAssign" | "ShiftLeftAssign" | "ShiftRightAssign" |
    "Function" | "ExternalFunction" | "Method" | "StaticMethod" | "Requirement" | "CatchParameter" |
    "ArrowParameter" | "NegativeArgument" | "OperatorKey" | "Interface" | "Implements" | "ReceiverParameter" |
    "Member" | "Field" | "Constructor" | "ConstructorTarget" | "Decorator" | "Class" | "Import" | "TypeImport" |
    "ExportList" | "TypeExport" | "Link" | "TypeLink" | "Await" | "Arrow" | "Construct" | "Call" | "Index" |
    "GroupedExpression" | "LogicalNot" | "Complement" | "UnaryPlus" | "UnaryMinus" | "Conditional" | "Add" |
    "Subtract" | "Multiply" | "Divide" | "Remainder" | "BitAnd" | "BitOr" | "BitXor" | "ShiftLeft" | "ShiftRight"
    | "Less" | "LessEqual" | "Greater" | "GreaterEqual" | "Coalesce" | "LogicalAnd" | "LogicalOr" | "StrictEqual"
    | "StrictNotEqual" | "Parameter" | "GroupedType" | "UnionType" | "OriginMap" | "OriginField" | "FunctionType"
    | "SignatureInput" | "TypeAlias" | "TypeApplication" | "TypeArguments" | "TypeParameters" | "TypeParameter";

function nodeKind(form: SyntaxForm): NodeKind {
    if (form.same(formModule)) return "Module";
    if (form.same(formOperatorBase)) return "OperatorBase";
    if (form.same(formReceiverName)) return "ReceiverName";
    if (form.same(formMemberName)) return "MemberName";
    if (form.same(formConstructorName)) return "ConstructorName";
    if (form.same(formDecoratorName)) return "DecoratorName";
    if (form.same(formLinkName)) return "LinkName";
    if (form.same(formBindingName)) return "BindingName";
    if (form.same(formTypeName)) return "TypeName";
    if (form.same(formTypeHead)) return "TypeHead";
    if (form.same(formValueName)) return "ValueName";
    if (form.same(formStringLiteral)) return "StringLiteral";
    if (form.same(formModulePath)) return "ModulePath";
    if (form.same(formSelfType)) return "SelfType";
    if (form.same(formVoidType)) return "VoidType";
    if (form.same(formBooleanType)) return "BooleanType";
    if (form.same(formStringType)) return "StringType";
    if (form.same(formNeverType)) return "NeverType";
    if (form.same(formNullType)) return "NullType";
    if (form.same(formUndefinedType)) return "UndefinedType";
    if (form.same(formIntegerArgument)) return "IntegerArgument";
    if (form.same(formMagnitude)) return "Magnitude";
    if (form.same(formTrueArgument)) return "TrueArgument";
    if (form.same(formFalseArgument)) return "FalseArgument";
    if (form.same(formStatic)) return "Static";
    if (form.same(formPrivate)) return "Private";
    if (form.same(formPublic)) return "Public";
    if (form.same(formReadonly)) return "Readonly";
    if (form.same(formThis)) return "This";
    if (form.same(formIntegerLiteral)) return "IntegerLiteral";
    if (form.same(formFloatLiteral)) return "FloatLiteral";
    if (form.same(formTrueLiteral)) return "TrueLiteral";
    if (form.same(formFalseLiteral)) return "FalseLiteral";
    if (form.same(formNullLiteral)) return "NullLiteral";
    if (form.same(formTry)) return "Try";
    if (form.same(formCatch)) return "Catch";
    if (form.same(formFinally)) return "Finally";
    if (form.same(formBlock)) return "Block";
    if (form.same(formIf)) return "If";
    if (form.same(formFor)) return "For";
    if (form.same(formWhile)) return "While";
    if (form.same(formBreak)) return "Break";
    if (form.same(formContinue)) return "Continue";
    if (form.same(formReturn)) return "Return";
    if (form.same(formExpressionStatement)) return "ExpressionStatement";
    if (form.same(formThrow)) return "Throw";
    if (form.same(formYield)) return "Yield";
    if (form.same(formUsing)) return "Using";
    if (form.same(formLet)) return "Let";
    if (form.same(formConst)) return "Const";
    if (form.same(formUninitializedLet)) return "UninitializedLet";
    if (form.same(formForUpdate)) return "ForUpdate";
    if (form.same(formModuleConstant)) return "ModuleConstant";
    if (form.same(formAssign)) return "Assign";
    if (form.same(formPlusAssign)) return "PlusAssign";
    if (form.same(formMinusAssign)) return "MinusAssign";
    if (form.same(formStarAssign)) return "StarAssign";
    if (form.same(formSlashAssign)) return "SlashAssign";
    if (form.same(formPercentAssign)) return "PercentAssign";
    if (form.same(formXorAssign)) return "XorAssign";
    if (form.same(formAmpAssign)) return "AmpAssign";
    if (form.same(formPipeAssign)) return "PipeAssign";
    if (form.same(formShiftLeftAssign)) return "ShiftLeftAssign";
    if (form.same(formShiftRightAssign)) return "ShiftRightAssign";
    if (form.same(formFunction)) return "Function";
    if (form.same(formExternalFunction)) return "ExternalFunction";
    if (form.same(formMethod)) return "Method";
    if (form.same(formStaticMethod)) return "StaticMethod";
    if (form.same(formRequirement)) return "Requirement";
    if (form.same(formCatchParameter)) return "CatchParameter";
    if (form.same(formArrowParameter)) return "ArrowParameter";
    if (form.same(formNegativeArgument)) return "NegativeArgument";
    if (form.same(formOperatorKey)) return "OperatorKey";
    if (form.same(formInterface)) return "Interface";
    if (form.same(formImplements)) return "Implements";
    if (form.same(formReceiverParameter)) return "ReceiverParameter";
    if (form.same(formMember)) return "Member";
    if (form.same(formField)) return "Field";
    if (form.same(formConstructor)) return "Constructor";
    if (form.same(formConstructorTarget)) return "ConstructorTarget";
    if (form.same(formDecorator)) return "Decorator";
    if (form.same(formClass)) return "Class";
    if (form.same(formImport)) return "Import";
    if (form.same(formTypeImport)) return "TypeImport";
    if (form.same(formExportList)) return "ExportList";
    if (form.same(formTypeExport)) return "TypeExport";
    if (form.same(formLink)) return "Link";
    if (form.same(formTypeLink)) return "TypeLink";
    if (form.same(formAwait)) return "Await";
    if (form.same(formArrow)) return "Arrow";
    if (form.same(formConstruct)) return "Construct";
    if (form.same(formCall)) return "Call";
    if (form.same(formIndex)) return "Index";
    if (form.same(formGroupedExpression)) return "GroupedExpression";
    if (form.same(formLogicalNot)) return "LogicalNot";
    if (form.same(formComplement)) return "Complement";
    if (form.same(formUnaryPlus)) return "UnaryPlus";
    if (form.same(formUnaryMinus)) return "UnaryMinus";
    if (form.same(formConditional)) return "Conditional";
    if (form.same(formAdd)) return "Add";
    if (form.same(formSubtract)) return "Subtract";
    if (form.same(formMultiply)) return "Multiply";
    if (form.same(formDivide)) return "Divide";
    if (form.same(formRemainder)) return "Remainder";
    if (form.same(formBitAnd)) return "BitAnd";
    if (form.same(formBitOr)) return "BitOr";
    if (form.same(formBitXor)) return "BitXor";
    if (form.same(formShiftLeft)) return "ShiftLeft";
    if (form.same(formShiftRight)) return "ShiftRight";
    if (form.same(formLess)) return "Less";
    if (form.same(formLessEqual)) return "LessEqual";
    if (form.same(formGreater)) return "Greater";
    if (form.same(formGreaterEqual)) return "GreaterEqual";
    if (form.same(formCoalesce)) return "Coalesce";
    if (form.same(formLogicalAnd)) return "LogicalAnd";
    if (form.same(formLogicalOr)) return "LogicalOr";
    if (form.same(formStrictEqual)) return "StrictEqual";
    if (form.same(formStrictNotEqual)) return "StrictNotEqual";
    if (form.same(formParameter)) return "Parameter";
    if (form.same(formGroupedType)) return "GroupedType";
    if (form.same(formUnionType)) return "UnionType";
    if (form.same(formOriginMap)) return "OriginMap";
    if (form.same(formOriginField)) return "OriginField";
    if (form.same(formFunctionType)) return "FunctionType";
    if (form.same(formSignatureInput)) return "SignatureInput";
    if (form.same(formTypeAlias)) return "TypeAlias";
    if (form.same(formTypeApplication)) return "TypeApplication";
    if (form.same(formTypeArguments)) return "TypeArguments";
    if (form.same(formTypeParameters)) return "TypeParameters";
    if (form.same(formTypeParameter)) return "TypeParameter";
    throw new Error("Unknown syntax form");
}

export type NodeRange = ReferenceRange<NodeId>;

export class ChildRange {
    readonly #data: borrow<ProgramData>;
    readonly #node: NodeId;

    constructor(data: ProgramData, node: owned<NodeId>) {
        this.#data = data;
        this.#node = node;
    }

    count(): uint32 { return this.#data.bindings.syntax().childCount(this.#node); }

    at(position: uint32): NodeRef {
        const child = this.#data.bindings.syntax().child(this.#node, position);
        return issueCredential(this.#data.refs.node, child.index());
    }
}

export class CheckedNode {
    readonly #data: borrow<ProgramData>;
    readonly #node: NodeId;

    constructor(data: ProgramData, node: owned<NodeId>) {
        this.#data = data;
        this.#node = node;
    }

    kind(): NodeKind { return nodeKind(this.#data.bindings.syntax().kind(this.#node)); }
    span(): Span { return this.#data.bindings.syntax().span(this.#node); }
    functionModifier(): Span | null {
        const modifier = this.#data.bindings.syntax().functionModifier(this.#node);
        return modifier === null ? null : readSpan(modifier.span);
    }
    children(): ChildRange { return new ChildRange(this.#data, this.#node); }
    exported(): boolean { return this.#data.bindings.syntax().isExported(this.#node); }
    stringValue(): string { return this.#data.bindings.syntax().stringValue(this.#node); }
    name(): string { return this.#data.bindings.syntax().spelling(this.#node); }
}

export class SourceUnit {
    readonly #data: borrow<ProgramData>;
    readonly #file: borrow<SyntaxFile>;

    constructor(data: ProgramData, position: owned<uint32>) {
        this.#data = data;
        this.#file = data.bindings.syntax().file(position);
    }

    key(): ModuleKey { return this.#file.parsed.unit().key(); }
    logicalPath(): string { return this.#file.parsed.unit().logicalPath(); }
    diagnosticPath(): string { return this.#file.parsed.unit().diagnosticPath(); }
    text(): string { return this.#file.parsed.unit().text().content(); }
    lineAt(offset: uint32): uint32 | null { return this.#file.parsed.lineAt(offset); }
    columnAt(offset: uint32): uint32 | null { return this.#file.parsed.columnAt(offset); }
    root(): NodeRef { return issueCredential(this.#data.refs.node, this.#file.root().index()); }

    nodes(): NodeRange {
        return new ReferenceRange<NodeId>(this.#data.refs.node, this.#file.start, this.#file.parsed.count());
    }

    node(reference: NodeRef): Read<CheckedNode> {
        const position = validate(this.#data.refs.node, reference, this.#data.bindings.syntax().count());
        if (!position.ok()) return Read.failure<CheckedNode>(position.issue());
        const node = new NodeId(position.value());
        if (this.#data.bindings.syntax().fileOf(node).position !== this.#file.position) return Read.crossed<CheckedNode>();
        return Read.success(new CheckedNode(this.#data, node));
    }
}
