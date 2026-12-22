import type { NodeKind, UseKind } from "../platform/vocabulary.js";
import { Error, Fin, FixedArray } from "../platform/core.js";
import type { SyntaxForm } from "../syntax/forms.js";
import type { Bodies } from "../check/body-data.js";
import { type ContextId, type NodeId } from "../base/ids.js";

// Built once per published program. Keep each vocabulary in the order of
// its defining tags and validate the full mapping in the inventory test.
export class KindNames {
    private readonly forms: FixedArray<string, 130>;
    private readonly actions: FixedArray<string, 115>;
    private readonly headers: FixedArray<string, 45>;

    constructor() {
        this.forms = new FixedArray<string, 130>(
            "Module", "OperatorBase", "ReceiverName", "MemberName", "ConstructorName", "DecoratorName", "LinkName",
            "BindingName", "TypeName", "TypeHead", "ValueName", "StringLiteral", "ModulePath", "SelfType",
            "VoidType", "BooleanType", "StringType", "NeverType", "NullType", "UndefinedType", "IntegerArgument",
            "Magnitude", "TrueArgument", "FalseArgument", "Static", "Private", "Public", "Readonly", "This",
            "IntegerLiteral", "FloatLiteral", "TrueLiteral", "FalseLiteral", "NullLiteral", "Try", "Catch",
            "Finally", "Block", "If", "For", "While", "Break", "Continue", "Return", "ExpressionStatement",
            "Throw", "Yield", "Using", "Let", "Const", "UninitializedLet", "ForUpdate", "ModuleConstant", "Assign",
            "PlusAssign", "MinusAssign", "StarAssign", "SlashAssign", "PercentAssign", "XorAssign", "AmpAssign",
            "PipeAssign", "ShiftLeftAssign", "ShiftRightAssign", "Function", "ExternalFunction", "Method",
            "StaticMethod", "Requirement", "CatchParameter", "ArrowParameter", "NegativeArgument", "OperatorKey",
            "Interface", "Implements", "ReceiverParameter", "Member", "Field", "Constructor", "ConstructorTarget",
            "Decorator", "Class", "Import", "TypeImport", "ExportList", "TypeExport", "Link", "TypeLink", "Await",
            "Arrow", "Construct", "Call", "Index", "GroupedExpression", "LogicalNot", "Complement", "UnaryPlus",
            "UnaryMinus", "Conditional", "Add", "Subtract", "Multiply", "Divide", "Remainder", "BitAnd", "BitOr",
            "BitXor", "ShiftLeft", "ShiftRight", "Less", "LessEqual", "Greater", "GreaterEqual", "Coalesce",
            "LogicalAnd", "LogicalOr", "StrictEqual", "StrictNotEqual", "Parameter", "GroupedType", "UnionType",
            "OriginMap", "OriginField", "FunctionType", "SignatureInput", "TypeAlias", "TypeApplication",
            "TypeArguments", "TypeParameters", "TypeParameter");
        this.actions = new FixedArray<string, 115>(
            "StaticRead", "ComptimeTarget", "Comptime", "ModuleConstant", "ConstantRead", "Break", "Continue",
            "ClassQualifier", "OperatorCall", "OperatorUpdate", "Coalesce", "Conditional", "AndThen", "OrElse",
            "TypeTest", "PatternTarget", "Await", "Yield", "ResourceBuild", "ResourceTarget", "ResourceCall",
            "PayloadRead", "PayloadPlace", "PayloadCopy", "FixedArrayZero", "FixedArrayElements", "ArrayName",
            "ArrayTarget", "FinQualifier", "FinFactoryName", "FinFactory", "FinFrom", "Branch", "Try",
            "CopyTarget", "ExplicitCopy", "MoveTarget", "ExplicitMove", "CatchParameter", "ConditionalLocalWrite",
            "LocalName", "DeclareLocal", "BindLocal", "LocalRead", "LocalCopy", "LocalPlace", "InitializeLocal",
            "ReplaceLocal", "MethodCall", "MethodTarget", "MethodName", "Construct", "ConditionalFieldWrite",
            "FieldName", "InitializeField", "ReplaceField", "IndexRead", "IndexCopy", "IndexPlace", "FieldRead",
            "FieldCopy", "FieldPlace", "Arithmetic", "Compound", "OverflowTarget", "CheckOverflow", "Numeric",
            "Throw", "Catch", "Finally", "ResourceName", "ResourceConstructor", "OperationName", "PayloadName",
            "ReplacePayload", "Acknowledgement", "ReplaceIndex", "TypeName", "StaticArgument", "ReceiverCopy",
            "Receiver", "ConstructorTarget", "ConstructorName", "LiteralSign", "True", "False", "String",
            "Absence", "Group", "Not", "Equal", "NotEqual", "Return", "Discard", "ParameterRead", "ParameterCopy",
            "ParameterPlace", "InitializeParameter", "ConditionalParameterWrite", "ReplaceParameter",
            "ExternalValue", "ExternalTarget", "FunctionValue", "FunctionTarget", "SourceCall", "ExternalCall",
            "Unsafe", "UnsafeTarget", "ValueCall", "ConversionTarget", "Convert", "ArrowParameter",
            "ArrowParameterName", "Closure", "MoveClosure");
        this.headers = new FixedArray<string, 45>(
            "Method", "MethodTemplate", "StaticMethod", "StaticMethodTemplate", "Constructor",
            "ConstructorTemplate", "Function", "FunctionTemplate", "ExternalFunction", "Interface", "Requirement",
            "Field", "Class", "TypeAlias", "StaticArgument", "StaticBound", "Magnitude", "OperatorKey",
            "OperatorBase", "ConstructorBound", "ArityLiteral", "ConstraintApplication", "TypeArguments",
            "Implements", "ReceiverParameter", "ReceiverName", "Static", "Private", "Public", "Readonly",
            "Decorator", "DecoratorName", "DefiningName", "Parameter", "ParameterName", "Annotation", "Block",
            "OriginTerm", "SignatureInput", "SignatureName", "TypeName", "TypeHead", "TypeParameters",
            "TypeParameter", "TypeParameterName");
    }

    node(form: SyntaxForm): NodeKind {
        const index = Fin.from<130>(form.ordinal());
        if (index === null) throw new Error("Unknown syntax form");
        return this.forms[index];
    }

    use(bodies: Bodies, site: NodeId, context: ContextId): UseKind | null {
        const role = bodies.headerAt(site, context);
        if (role !== null) {
            const header = Fin.from<45>(role.ordinal());
            if (header === null) throw new Error("Missing checked header name");
            return this.headers[header];
        }
        const action = bodies.actionIn(site, context);
        if (action === null) return null;
        const index = Fin.from<115>(action.kind.ordinal());
        if (index === null) throw new Error("Invalid checked operation");
        return this.actions[index];
    }
}
