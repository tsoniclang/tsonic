export type NumericKind = "Int8" | "Int16" | "Int32" | "Int64" | "UInt8" | "UInt16" | "UInt32" | "UInt64"
    | "Float16" | "BFloat16" | "Float32" | "Float64";
export type TypeKind = NumericKind | "Boolean" | "String" | "Never" | "Absence" | "Void" | "Array" | "Index"
    | "Shared" | "Weak" | "Atomic" | "Mutex" | "Guard" | "Task" | "Sequence" | "Error" | "Self" | "TypeConstructor"
    | "StaticValue" | "Callable" | "Variable" | "Union" | "Nominal" | "Interface" | "Application" | "Wildcard";
type AssignmentToken = "Assign" | "PlusAssign" | "MinusAssign" | "StarAssign" | "SlashAssign" | "PercentAssign"
    | "XorAssign" | "AmpAssign" | "PipeAssign" | "ShiftLeftAssign" | "ShiftRightAssign"
    | "ShiftRightUnsignedAssign" | "PowerAssign" | "CoalesceAssign" | "AndAssign" | "OrAssign";
type NumericToken = "Integer" | "Float";
export type TokenKind = "Export" | "Function" | "Void" | "BooleanType" | "Word"
    | "LParen" | "RParen" | "Colon" | "LBrace" | "RBrace" | "Semicolon"
    | "LBracket" | "RBracket" | "At" | "Comma" | "Dot" | "Less" | "Greater" | "Tilde"
    | "LessEqual" | "GreaterEqual" | "ShiftLeft" | "ShiftRight" | "ShiftRightUnsigned"
    | "Power" | "Increment" | "Decrement"
    | "Plus" | "Minus" | "Star" | "Slash" | "Percent" | "Xor" | "Amp" | "Pipe"
    | AssignmentToken | "And" | "Or" | "Coalesce" | "Question"
    | "Bang" | "Equal" | "NotEqual" | "Arrow" | NumericToken | "String"
    | "Template" | "Pattern" | "End" | "Error" | "Other";
