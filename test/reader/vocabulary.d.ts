// Expected spellings in the assertion client. The portable producers
// select these names and their payloads. This module has no runtime values.

export type NumericKind = "Int8" | "Int16" | "Int32" | "Int64" | "UInt8" | "UInt16" | "UInt32" | "UInt64"
    | "Float32" | "Float64";
export type TypeKind = NumericKind | "Boolean" | "String" | "Never" | "Absence" | "Void" | "FixedArray" | "Fin"
    | "Shared" | "Weak" | "Atomic" | "Mutex" | "Guard" | "Task" | "Sequence" | "Error" | "Self" | "TypeConstructor"
    | "StaticValue" | "Callable" | "Variable" | "Union" | "Nominal" | "Interface" | "Application" | "Wildcard";

export type Dimension = "modules" | "bytes" | "nodes" | "diagnostics" | "depth" | "work" | "instances"
    | "evaluationSteps" | "evaluationFrames" | "evaluationBytes";
export type SourceCode = "SYN01" | "SYN02" | "SYN03" | "SYN04" | "SYN05" | "SYN06" | "SYN07" | "SYN08" | "SYN09"
    | "SYN10" | "SYN11" | "SYN12" | "BIND01" | "BIND02" | "BIND03" | "BIND04" | "SIG01" | "SIG02" | "SIG03" | "SIG04" | "ENTRY01"
    | "ENTRY02" | "ENTRY03" | "ENTRY04" | "ENTRY05" | "BODY01" | "BODY02" | "BODY03" | "BODY04" | "BODY05"
    | "LINK01" | "LINK02" | "LINK03" | "LINK04" | "LINK05" | "LINK06" | "CALL01" | "CALL02" | "CALL03" | "CALL04"
    | "NUM01" | "NUM02" | "NUM03" | "NUM04" | "BIND05" | "CALL05" | "SIG05" | "SIG06" | "FIELD01" | "FIELD02"
    | "FIELD03" | "FIELD04" | "FIELD05" | "FIELD06" | "SIG07" | "LOCAL01" | "LOCAL02" | "LOCAL03" | "SIG08"
    | "ACCESS01" | "ACCESS02" | "ACCESS03" | "CAP01" | "CAP02" | "CAP03" | "CAP04" | "SIG09" | "IMPL01" | "IMPL02"
    | "KIND01" | "KIND02" | "OP01" | "OP02" | "OP03" | "SIG10" | "BOUND01" | "CALL06" | "LOOP01" | "LOOP02"
    | "CONST01" | "CONST02" | "CONST03" | "CONST04" | "KIND03" | "MOVE01" | "MOVE02" | "INDEX01" | "INDEX02"
    | "ARROW01" | "ARROW02" | "ORIGIN01" | "ORIGIN02" | "LOAN01" | "LOAN02" | "EXTERNAL01" | "EXTERNAL02"
    | "UNSAFE01" | "UNSAFE02" | "UNSAFE03" | "RESOURCE01" | "LOCK01" | "LOCK02" | "DROP01" | "DROP02" | "DROP03"
    | "FINISH01" | "FINISH02" | "FINISH03" | "CLOSE01" | "SUSPEND01" | "SUSPEND02" | "SUSPEND03" | "SEND01";
export type Operation = SourceCode | "inventory" | "decode" | "interface" | "class" | "decorator" | "link" | "module"
    | "function" | "parameter" | "type" | "alias" | "expression" | "statement" | "binding" | "headers" | "bodies"
    | "publication" | "specialization" | "conformance" | "flow" | "access" | "storage" | "constant" | "literal"
    | "candidate" | "resolution" | "dependency" | "alternatives" | "ordering" | "selection" | "substitution"
    | "relation";
export type RefusalKind = "budget" | "capacity";

export type AssignmentToken = "Assign" | "PlusAssign" | "MinusAssign" | "StarAssign" | "SlashAssign" | "PercentAssign"
    | "XorAssign" | "AmpAssign" | "PipeAssign" | "ShiftLeftAssign" | "ShiftRightAssign";
export type NumericToken = "Integer" | "Float";
export type TokenKind = "Export" | "Function" | "Void" | "BooleanType" | "Word"
    | "LParen" | "RParen" | "Colon" | "LBrace" | "RBrace" | "Semicolon"
    | "LBracket" | "RBracket" | "At" | "Comma" | "Dot" | "Less" | "Greater" | "Tilde"
    | "LessEqual" | "GreaterEqual" | "ShiftLeft" | "ShiftRight"
    | "Plus" | "Minus" | "Star" | "Slash" | "Percent" | "Xor" | "Amp" | "Pipe"
    | AssignmentToken | "And" | "Or" | "Coalesce" | "Question"
    | "Bang" | "Equal" | "NotEqual" | "Arrow" | NumericToken | "String"
    | "End" | "Error" | "Other";
export type Expectation = TokenKind | "Statement" | "From" | "BindingName" | "Result" | "Type" | "Expression" | "CatchOrFinally";
export type TypeProduction = "Bound" | "Constraint" | "Local" | "Parameters" | "Result" | "TypeAlias" | "Class" | "Expression";
export type HandlerClause = "Catch" | "Finally";
export type ProtectedForm = "Try" | HandlerClause;
export type ContainerForm = "Block" | "If" | "For" | "While";
export type StatementProduction = "Break" | "Continue" | "Return" | "ExpressionStatement" | "Throw" | "Yield" | "Using";
export type Production = TypeProduction | ProtectedForm | ContainerForm | StatementProduction
    | "Interface" | "Decorator" | "ModuleList" | "Declaration" | "BindingName";

export type EvaluationFault = "Overflow" | "ZeroDivisor" | "ShiftRange" | "ConversionRange" | "Bounds" | "Throw";
export type ActualText = EvaluationFault | TokenKind | TypeKind | "Fallthrough" | "Type";
export type ExpectedText = Expectation | "Value" | TypeKind | "Constructor" | "ImplicitlyCopyable" | "Scalar" | "Numeric";

export type DescriptorField = "key" | "logicalPath" | "diagnosticPath" | "utf8";
export type RowField = "row" | DescriptorField;
export type EnvelopeField = "prelude" | "project" | "root" | "inputs" | "limits" | "evaluation";
export type InvalidField = "external" | "mappings" | EnvelopeField | Dimension | RowField;
export type InputCode = "IN01" | "IN02" | "IN03" | "IN04" | "IN05" | "IN06" | "IN07" | "IN08" | "IN09";

export type ExternalWrite = "None" | "Contents" | "Replace";
export type ExternalCallback = "Never" | "DuringCall" | "Retained";
export type ExternalFailure = "Never" | "MayFail";
export type ExternalAffinity = "Independent" | "CallingThread";
export type ExternalCondition = "None" | "ExcludeSignedMinimum" | "Residual";

export type ConstantKind = NumericKind | "String" | "Boolean" | "Absence" | "Fin" | "FixedArray" | "Nominal";

export type ReferenceCode = "REF01" | "REF02" | "REF03" | "REF04";

export type OutcomeKind = "Accepted" | "Rejected" | "Invalid" | "Limited";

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

export type ThreadCapability = "Sendable" | "Shareable";
export type TransferCapability = "Movable" | "Copyable" | "ImplicitlyCopyable";
export type ArgumentAccess = "ReadArgument" | "MutArgument" | "OwnedArgument";
export type OriginShape = "Leaf" | "Subtree" | "Common";
export type ResultAccess = "Read" | "Mut" | "Value";
export type StandardModule = "Core" | "Collections" | "Resources";
export type CoreKind = "Scalar" | "Resource" | "Collection" | "Capability"
    | "ComptimeOperation" | "OverflowScope" | "MutableAccess" | "OriginContract"
    | "BorrowAccess" | "OwnedAccess" | "OperatorTable" | "ConstructorBound"
    | "PatternOperation" | "UnsafeOperation" | "MoveOperation" | "CopyOperation"
    | "ReferenceDecorator" | "DropDecorator" | "FinishDecorator";
export type RootKind = "Application" | "Library";
export type FunctionKind = "Ordinary" | "Async" | "Generator";

export type ReleaseKind = "Release" | "GuardRelease" | "MustFinish";
export type ExitKind = "Throw" | "Close" | "Break" | "Continue" | "Normal" | "Return" | "NoReturn";

export type ConversionRule = "Preserve" | "IntegerModulo" | "RoundInteger" | "TruncateOrFault" | "RoundFloat";
export type ResourceOperation = "Weaken" | "Upgrade" | "Lock" | "Load" | "Store";
export type UseKind = "StaticRead" | "ComptimeTarget" | "Comptime" | "ModuleConstant" | "ConstantRead" | "Break"
    | "Continue" | "ClassQualifier" | "OperatorCall" | "OperatorUpdate" | "Coalesce" | "Conditional" | "AndThen"
    | "OrElse" | "TypeTest" | "PatternTarget" | "Await" | "Yield" | "ResourceBuild" | "ResourceTarget"
    | "ResourceCall" | "PayloadRead" | "PayloadPlace" | "PayloadCopy" | "FixedArrayZero" | "FixedArrayElements"
    | "ArrayName" | "ArrayTarget" | "FinQualifier" | "FinFactoryName" | "FinFactory" | "FinFrom" | "Branch" | "Try"
    | "CopyTarget" | "ExplicitCopy" | "MoveTarget" | "ExplicitMove" | "CatchParameter" | "ConditionalLocalWrite"
    | "LocalName" | "DeclareLocal" | "BindLocal" | "LocalRead" | "LocalCopy" | "LocalPlace" | "InitializeLocal"
    | "ReplaceLocal" | "MethodCall" | "MethodTarget" | "MethodName" | "Construct" | "ConditionalFieldWrite"
    | "FieldName" | "InitializeField" | "ReplaceField" | "IndexRead" | "IndexCopy" | "IndexPlace" | "FieldRead"
    | "FieldCopy" | "FieldPlace" | "Arithmetic" | "Compound" | "OverflowTarget" | "CheckOverflow" | "Numeric"
    | "Throw" | "Catch" | "Finally" | "ResourceName" | "ResourceConstructor" | "OperationName" | "PayloadName"
    | "ReplacePayload" | "Acknowledgement" | "ReplaceIndex" | "ReceiverCopy" | "Receiver" | "ConstructorTarget"
    | "ConstructorName" | "LiteralSign" | "True" | "False" | "String" | "Absence" | "Group" | "Not" | "Equal"
    | "NotEqual" | "Return" | "Discard" | "ParameterRead" | "ParameterCopy" | "ParameterPlace"
    | "InitializeParameter" | "ConditionalParameterWrite" | "ReplaceParameter" | "ExternalValue" | "ExternalTarget"
    | "FunctionValue" | "FunctionTarget" | "SourceCall" | "ExternalCall" | "Unsafe" | "UnsafeTarget" | "ValueCall"
    | "ConversionTarget" | "Convert" | "ArrowParameter" | "ArrowParameterName" | "Closure" | "MoveClosure"
    | "Method" | "MethodTemplate" | "StaticMethod" | "StaticMethodTemplate"
    | "Constructor" | "ConstructorTemplate" | "Function" | "FunctionTemplate" | "ExternalFunction" | "Interface"
    | "Requirement" | "Field" | "Class" | "TypeAlias" | "StaticArgument" | "StaticBound" | "Magnitude"
    | "OperatorKey" | "OperatorBase" | "ConstructorBound" | "ArityLiteral" | "ConstraintApplication"
    | "TypeArguments" | "Implements" | "ReceiverParameter" | "ReceiverName" | "Static" | "Private" | "Public"
    | "Readonly" | "Decorator" | "DecoratorName" | "DefiningName" | "Parameter" | "ParameterName" | "Annotation"
    | "Block" | "OriginTerm" | "SignatureInput" | "SignatureName" | "TypeName" | "TypeHead" | "TypeParameters"
    | "TypeParameter" | "TypeParameterName";
export type BranchOutcome = "Then" | "Else" | "Either" | "Neither";
export type NumericOperator = "Add" | "Subtract" | "Multiply" | "Divide" | "Remainder" | "BitAnd" | "BitOr" |
    "BitXor" | "ShiftLeft" | "ShiftRight" | "Less" | "LessEqual" | "Greater" | "GreaterEqual" | "Positive" |
    "Negate" | "Complement";
export type ArithmeticPolicy = "Exact" | "Wrapping" | "Checked" | "IEEE";
export type ReceiverAccess = "Read" | "Mut" | "Owned";
export type InvocationEndpoint = "SourceEndpoint" | "TemplateEndpoint" | "RequirementEndpoint" | "InterfaceEndpoint"
    | "ExternalEndpoint" | "CallableValueEndpoint";
export type ReleaseRole = "Binding" | "Temporary" | "Installation" | "Overwrite";
export type IndexMode = "Constant" | "Bounded" | "Dynamic";
export type CallableAccess = "Read" | "Mut";
export type CallReceiver = ReceiverAccess | "Static";
export type PlacePart = "Whole" | "Payload";
export type LiveRole = "Binding" | "Prepared";
export type CallArgument = ArgumentAccess | "MoveArgument";
