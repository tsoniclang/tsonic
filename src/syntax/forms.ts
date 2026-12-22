import { Error, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";

// Stored by value in completion order and in the final source tree.
export class SyntaxForm implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 129) throw new Error("Invalid syntax form");
        this.code = code;
    }

    ordinal(): uint32 { return this.code; }
    same(other: SyntaxForm): boolean { return this.code === other.code; }
    name(): boolean { return this.code >= formOperatorBase.code && this.code <= formValueName.code; }
    text(): boolean { return this.code >= formOperatorBase.code && this.code <= formModulePath.code; }
    leaf(): boolean { return this.code >= formSelfType.code && this.code <= formNullLiteral.code; }
    enclosing(): boolean { return this.code >= formTry.code; }

    moduleDeclaration(): boolean {
        return this.same(formClass) || this.same(formInterface) || this.same(formTypeAlias)
            || this.same(formModuleConstant) || this.same(formFunction) || this.same(formExternalFunction);
    }

    memberDeclaration(): boolean {
        return this.same(formRequirement) || this.same(formField) || this.same(formConstructor)
            || this.same(formMethod) || this.same(formStaticMethod);
    }

    callable(): boolean { return this.code >= formFunction.code && this.code <= formRequirement.code; }
}

export const formModule = new SyntaxForm(0);

export const formOperatorBase = new SyntaxForm(1);
export const formReceiverName = new SyntaxForm(2);
export const formMemberName = new SyntaxForm(3);
export const formConstructorName = new SyntaxForm(4);
export const formDecoratorName = new SyntaxForm(5);
export const formLinkName = new SyntaxForm(6);
export const formBindingName = new SyntaxForm(7);
export const formTypeName = new SyntaxForm(8);
export const formTypeHead = new SyntaxForm(9);
export const formValueName = new SyntaxForm(10);
export const formStringLiteral = new SyntaxForm(11);
export const formModulePath = new SyntaxForm(12);

export const formSelfType = new SyntaxForm(13);
export const formVoidType = new SyntaxForm(14);
export const formBooleanType = new SyntaxForm(15);
export const formStringType = new SyntaxForm(16);
export const formNeverType = new SyntaxForm(17);
export const formNullType = new SyntaxForm(18);
export const formUndefinedType = new SyntaxForm(19);
export const formIntegerArgument = new SyntaxForm(20);
export const formMagnitude = new SyntaxForm(21);
export const formTrueArgument = new SyntaxForm(22);
export const formFalseArgument = new SyntaxForm(23);
export const formStatic = new SyntaxForm(24);
export const formPrivate = new SyntaxForm(25);
export const formPublic = new SyntaxForm(26);
export const formReadonly = new SyntaxForm(27);
export const formThis = new SyntaxForm(28);
export const formIntegerLiteral = new SyntaxForm(29);
export const formFloatLiteral = new SyntaxForm(30);
export const formTrueLiteral = new SyntaxForm(31);
export const formFalseLiteral = new SyntaxForm(32);
export const formNullLiteral = new SyntaxForm(33);

export const formTry = new SyntaxForm(34);
export const formCatch = new SyntaxForm(35);
export const formFinally = new SyntaxForm(36);
export const formBlock = new SyntaxForm(37);
export const formIf = new SyntaxForm(38);
export const formFor = new SyntaxForm(39);
export const formWhile = new SyntaxForm(40);
export const formBreak = new SyntaxForm(41);
export const formContinue = new SyntaxForm(42);
export const formReturn = new SyntaxForm(43);
export const formExpressionStatement = new SyntaxForm(44);
export const formThrow = new SyntaxForm(45);
export const formYield = new SyntaxForm(46);
export const formUsing = new SyntaxForm(47);
export const formLet = new SyntaxForm(48);
export const formConst = new SyntaxForm(49);
export const formUninitializedLet = new SyntaxForm(50);
export const formForUpdate = new SyntaxForm(51);
export const formModuleConstant = new SyntaxForm(52);
export const formAssign = new SyntaxForm(53);
export const formPlusAssign = new SyntaxForm(54);
export const formMinusAssign = new SyntaxForm(55);
export const formStarAssign = new SyntaxForm(56);
export const formSlashAssign = new SyntaxForm(57);
export const formPercentAssign = new SyntaxForm(58);
export const formXorAssign = new SyntaxForm(59);
export const formAmpAssign = new SyntaxForm(60);
export const formPipeAssign = new SyntaxForm(61);
export const formShiftLeftAssign = new SyntaxForm(62);
export const formShiftRightAssign = new SyntaxForm(63);
export const formFunction = new SyntaxForm(64);
export const formExternalFunction = new SyntaxForm(65);
export const formMethod = new SyntaxForm(66);
export const formStaticMethod = new SyntaxForm(67);
export const formRequirement = new SyntaxForm(68);
export const formCatchParameter = new SyntaxForm(69);
export const formArrowParameter = new SyntaxForm(70);
export const formNegativeArgument = new SyntaxForm(71);
export const formOperatorKey = new SyntaxForm(72);
export const formInterface = new SyntaxForm(73);
export const formImplements = new SyntaxForm(74);
export const formReceiverParameter = new SyntaxForm(75);
export const formMember = new SyntaxForm(76);
export const formField = new SyntaxForm(77);
export const formConstructor = new SyntaxForm(78);
export const formConstructorTarget = new SyntaxForm(79);
export const formDecorator = new SyntaxForm(80);
export const formClass = new SyntaxForm(81);
export const formImport = new SyntaxForm(82);
export const formTypeImport = new SyntaxForm(83);
export const formExportList = new SyntaxForm(84);
export const formTypeExport = new SyntaxForm(85);
export const formLink = new SyntaxForm(86);
export const formTypeLink = new SyntaxForm(87);
export const formAwait = new SyntaxForm(88);
export const formArrow = new SyntaxForm(89);
export const formConstruct = new SyntaxForm(90);
export const formCall = new SyntaxForm(91);
export const formIndex = new SyntaxForm(92);
export const formGroupedExpression = new SyntaxForm(93);
export const formLogicalNot = new SyntaxForm(94);
export const formComplement = new SyntaxForm(95);
export const formUnaryPlus = new SyntaxForm(96);
export const formUnaryMinus = new SyntaxForm(97);
export const formConditional = new SyntaxForm(98);
export const formAdd = new SyntaxForm(99);
export const formSubtract = new SyntaxForm(100);
export const formMultiply = new SyntaxForm(101);
export const formDivide = new SyntaxForm(102);
export const formRemainder = new SyntaxForm(103);
export const formBitAnd = new SyntaxForm(104);
export const formBitOr = new SyntaxForm(105);
export const formBitXor = new SyntaxForm(106);
export const formShiftLeft = new SyntaxForm(107);
export const formShiftRight = new SyntaxForm(108);
export const formLess = new SyntaxForm(109);
export const formLessEqual = new SyntaxForm(110);
export const formGreater = new SyntaxForm(111);
export const formGreaterEqual = new SyntaxForm(112);
export const formCoalesce = new SyntaxForm(113);
export const formLogicalAnd = new SyntaxForm(114);
export const formLogicalOr = new SyntaxForm(115);
export const formStrictEqual = new SyntaxForm(116);
export const formStrictNotEqual = new SyntaxForm(117);
export const formParameter = new SyntaxForm(118);
export const formGroupedType = new SyntaxForm(119);
export const formUnionType = new SyntaxForm(120);
export const formOriginMap = new SyntaxForm(121);
export const formOriginField = new SyntaxForm(122);
export const formFunctionType = new SyntaxForm(123);
export const formSignatureInput = new SyntaxForm(124);
export const formTypeAlias = new SyntaxForm(125);
export const formTypeApplication = new SyntaxForm(126);
export const formTypeArguments = new SyntaxForm(127);
export const formTypeParameters = new SyntaxForm(128);
export const formTypeParameter = new SyntaxForm(129);
