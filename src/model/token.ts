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

export function assignment(token: TokenKind): AssignmentToken | null {
    if (token === "Assign" || token === "PlusAssign" || token === "MinusAssign" || token === "StarAssign"
        || token === "SlashAssign" || token === "PercentAssign" || token === "XorAssign" || token === "AmpAssign"
        || token === "PipeAssign" || token === "ShiftLeftAssign" || token === "ShiftRightAssign") {
        return token;
    }
    return null;
}
