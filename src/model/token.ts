export type UpdateToken = "PlusAssign" | "MinusAssign" | "StarAssign" | "SlashAssign" | "PercentAssign"
    | "XorAssign" | "AmpAssign" | "PipeAssign" | "ShiftLeftAssign" | "ShiftRightAssign";

export type TokenKind = "Export" | "Function" | "Void" | "BooleanType" | "Word"
    | "LParen" | "RParen" | "Colon" | "LBrace" | "RBrace" | "Semicolon"
    | "LBracket" | "RBracket" | "At" | "Comma" | "Dot" | "Less" | "Greater" | "Tilde"
    | "LessEqual" | "GreaterEqual" | "ShiftLeft" | "ShiftRight"
    | "Plus" | "Minus" | "Star" | "Slash" | "Percent" | "Xor" | "Amp" | "Pipe"
    | UpdateToken | "And" | "Or" | "Coalesce" | "Question"
    | "Bang" | "Equal" | "NotEqual" | "Arrow" | "Assign" | "Integer" | "Float" | "String"
    | "End" | "Error" | "Other";

export type Expectation = TokenKind | "Statement" | "From" | "BindingName" | "Result" | "Type" | "Expression" | "CatchOrFinally";
export type TypeProduction = "Bound" | "Constraint" | "Local" | "Parameters" | "Result" | "TypeAlias" | "Class" | "Expression";
export type Production = TypeProduction | "Try" | "Catch" | "Finally" | "Throw" | "Yield" | "Using" | "For" | "While" | "Break" | "Continue" | "Interface" | "If" | "Decorator" | "ModuleList" | "Declaration" | "BindingName" | "Block" | "Return" | "ExpressionStatement";

export function assignment(token: TokenKind): "Assign" | UpdateToken | null {
    if (token === "Assign" || token === "PlusAssign" || token === "MinusAssign" || token === "StarAssign"
        || token === "SlashAssign" || token === "PercentAssign" || token === "XorAssign" || token === "AmpAssign"
        || token === "PipeAssign" || token === "ShiftLeftAssign" || token === "ShiftRightAssign") {
        return token;
    }
    return null;
}
