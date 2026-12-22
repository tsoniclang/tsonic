import type { ImplicitlyCopyable } from "../platform/core.js";
import type { NodeKind } from "../platform/vocabulary.js";

// Grammar labels are also published by the source reader.
class SyntaxForm implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) { this.label = label; }
    same(other: SyntaxForm): boolean { return this.label === other.label; }

    name(): boolean {
        return this.same(formOperatorBase) || this.same(formReceiverName) || this.same(formMemberName)
            || this.same(formConstructorName) || this.same(formDecoratorName) || this.same(formLinkName)
            || this.same(formBindingName) || this.same(formTypeName) || this.same(formTypeHead)
            || this.same(formValueName);
    }

    moduleDeclaration(): boolean {
        return this.same(formClass) || this.same(formInterface) || this.same(formTypeAlias)
            || this.same(formModuleConstant) || this.same(formFunction) || this.same(formExternalFunction);
    }

    memberDeclaration(): boolean {
        return this.same(formRequirement) || this.same(formField) || this.same(formConstructor)
            || this.same(formMethod) || this.same(formStaticMethod);
    }

    callable(): boolean {
        return this.same(formFunction) || this.same(formExternalFunction) || this.same(formMethod)
            || this.same(formStaticMethod) || this.same(formRequirement);
    }
}

export type { SyntaxForm };

export const formModule = new SyntaxForm("Module");
export const formOperatorBase = new SyntaxForm("OperatorBase");
export const formReceiverName = new SyntaxForm("ReceiverName");
export const formMemberName = new SyntaxForm("MemberName");
export const formConstructorName = new SyntaxForm("ConstructorName");
export const formDecoratorName = new SyntaxForm("DecoratorName");
export const formLinkName = new SyntaxForm("LinkName");
export const formBindingName = new SyntaxForm("BindingName");
export const formTypeName = new SyntaxForm("TypeName");
export const formTypeHead = new SyntaxForm("TypeHead");
export const formValueName = new SyntaxForm("ValueName");
export const formStringLiteral = new SyntaxForm("StringLiteral");
export const formModulePath = new SyntaxForm("ModulePath");
export const formSelfType = new SyntaxForm("SelfType");
export const formVoidType = new SyntaxForm("VoidType");
export const formBooleanType = new SyntaxForm("BooleanType");
export const formStringType = new SyntaxForm("StringType");
export const formNeverType = new SyntaxForm("NeverType");
export const formNullType = new SyntaxForm("NullType");
export const formUndefinedType = new SyntaxForm("UndefinedType");
export const formIntegerArgument = new SyntaxForm("IntegerArgument");
export const formMagnitude = new SyntaxForm("Magnitude");
export const formTrueArgument = new SyntaxForm("TrueArgument");
export const formFalseArgument = new SyntaxForm("FalseArgument");
export const formStatic = new SyntaxForm("Static");
export const formPrivate = new SyntaxForm("Private");
export const formPublic = new SyntaxForm("Public");
export const formReadonly = new SyntaxForm("Readonly");
export const formThis = new SyntaxForm("This");
export const formIntegerLiteral = new SyntaxForm("IntegerLiteral");
export const formFloatLiteral = new SyntaxForm("FloatLiteral");
export const formTrueLiteral = new SyntaxForm("TrueLiteral");
export const formFalseLiteral = new SyntaxForm("FalseLiteral");
export const formNullLiteral = new SyntaxForm("NullLiteral");
export const formTry = new SyntaxForm("Try");
export const formCatch = new SyntaxForm("Catch");
export const formFinally = new SyntaxForm("Finally");
export const formBlock = new SyntaxForm("Block");
export const formIf = new SyntaxForm("If");
export const formFor = new SyntaxForm("For");
export const formWhile = new SyntaxForm("While");
export const formBreak = new SyntaxForm("Break");
export const formContinue = new SyntaxForm("Continue");
export const formReturn = new SyntaxForm("Return");
export const formExpressionStatement = new SyntaxForm("ExpressionStatement");
export const formThrow = new SyntaxForm("Throw");
export const formYield = new SyntaxForm("Yield");
export const formUsing = new SyntaxForm("Using");
export const formLet = new SyntaxForm("Let");
export const formConst = new SyntaxForm("Const");
export const formUninitializedLet = new SyntaxForm("UninitializedLet");
export const formForUpdate = new SyntaxForm("ForUpdate");
export const formModuleConstant = new SyntaxForm("ModuleConstant");
export const formAssign = new SyntaxForm("Assign");
export const formPlusAssign = new SyntaxForm("PlusAssign");
export const formMinusAssign = new SyntaxForm("MinusAssign");
export const formStarAssign = new SyntaxForm("StarAssign");
export const formSlashAssign = new SyntaxForm("SlashAssign");
export const formPercentAssign = new SyntaxForm("PercentAssign");
export const formXorAssign = new SyntaxForm("XorAssign");
export const formAmpAssign = new SyntaxForm("AmpAssign");
export const formPipeAssign = new SyntaxForm("PipeAssign");
export const formShiftLeftAssign = new SyntaxForm("ShiftLeftAssign");
export const formShiftRightAssign = new SyntaxForm("ShiftRightAssign");
export const formFunction = new SyntaxForm("Function");
export const formExternalFunction = new SyntaxForm("ExternalFunction");
export const formMethod = new SyntaxForm("Method");
export const formStaticMethod = new SyntaxForm("StaticMethod");
export const formRequirement = new SyntaxForm("Requirement");
export const formCatchParameter = new SyntaxForm("CatchParameter");
export const formArrowParameter = new SyntaxForm("ArrowParameter");
export const formNegativeArgument = new SyntaxForm("NegativeArgument");
export const formOperatorKey = new SyntaxForm("OperatorKey");
export const formInterface = new SyntaxForm("Interface");
export const formImplements = new SyntaxForm("Implements");
export const formReceiverParameter = new SyntaxForm("ReceiverParameter");
export const formMember = new SyntaxForm("Member");
export const formField = new SyntaxForm("Field");
export const formConstructor = new SyntaxForm("Constructor");
export const formConstructorTarget = new SyntaxForm("ConstructorTarget");
export const formDecorator = new SyntaxForm("Decorator");
export const formClass = new SyntaxForm("Class");
export const formImport = new SyntaxForm("Import");
export const formTypeImport = new SyntaxForm("TypeImport");
export const formExportList = new SyntaxForm("ExportList");
export const formTypeExport = new SyntaxForm("TypeExport");
export const formLink = new SyntaxForm("Link");
export const formTypeLink = new SyntaxForm("TypeLink");
export const formAwait = new SyntaxForm("Await");
export const formArrow = new SyntaxForm("Arrow");
export const formConstruct = new SyntaxForm("Construct");
export const formCall = new SyntaxForm("Call");
export const formIndex = new SyntaxForm("Index");
export const formGroupedExpression = new SyntaxForm("GroupedExpression");
export const formLogicalNot = new SyntaxForm("LogicalNot");
export const formComplement = new SyntaxForm("Complement");
export const formUnaryPlus = new SyntaxForm("UnaryPlus");
export const formUnaryMinus = new SyntaxForm("UnaryMinus");
export const formConditional = new SyntaxForm("Conditional");
export const formAdd = new SyntaxForm("Add");
export const formSubtract = new SyntaxForm("Subtract");
export const formMultiply = new SyntaxForm("Multiply");
export const formDivide = new SyntaxForm("Divide");
export const formRemainder = new SyntaxForm("Remainder");
export const formBitAnd = new SyntaxForm("BitAnd");
export const formBitOr = new SyntaxForm("BitOr");
export const formBitXor = new SyntaxForm("BitXor");
export const formShiftLeft = new SyntaxForm("ShiftLeft");
export const formShiftRight = new SyntaxForm("ShiftRight");
export const formLess = new SyntaxForm("Less");
export const formLessEqual = new SyntaxForm("LessEqual");
export const formGreater = new SyntaxForm("Greater");
export const formGreaterEqual = new SyntaxForm("GreaterEqual");
export const formCoalesce = new SyntaxForm("Coalesce");
export const formLogicalAnd = new SyntaxForm("LogicalAnd");
export const formLogicalOr = new SyntaxForm("LogicalOr");
export const formStrictEqual = new SyntaxForm("StrictEqual");
export const formStrictNotEqual = new SyntaxForm("StrictNotEqual");
export const formParameter = new SyntaxForm("Parameter");
export const formGroupedType = new SyntaxForm("GroupedType");
export const formUnionType = new SyntaxForm("UnionType");
export const formOriginMap = new SyntaxForm("OriginMap");
export const formOriginField = new SyntaxForm("OriginField");
export const formFunctionType = new SyntaxForm("FunctionType");
export const formSignatureInput = new SyntaxForm("SignatureInput");
export const formTypeAlias = new SyntaxForm("TypeAlias");
export const formTypeApplication = new SyntaxForm("TypeApplication");
export const formTypeArguments = new SyntaxForm("TypeArguments");
export const formTypeParameters = new SyntaxForm("TypeParameters");
export const formTypeParameter = new SyntaxForm("TypeParameter");
