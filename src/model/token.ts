export type UpdateToken = "PlusAssign" | "MinusAssign" | "StarAssign" | "SlashAssign" | "PercentAssign"
    | "XorAssign" | "AmpAssign" | "PipeAssign" | "ShiftLeftAssign" | "ShiftRightAssign";

export type TokenKind = "Export" | "Function" | "Void" | "BooleanType" | "Word"
    | "LParen" | "RParen" | "Colon" | "LBrace" | "RBrace" | "Semicolon"
    | "LBracket" | "RBracket" | "At" | "Comma" | "Dot" | "Less" | "Greater" | "Tilde"
    | "LessEqual" | "GreaterEqual" | "ShiftLeft" | "ShiftRight" | "ShiftLeftAssign" | "ShiftRightAssign"
    | "Plus" | "Minus" | "Star" | "Slash" | "Percent" | "Xor" | "Amp" | "Pipe"
    | "PlusAssign" | "MinusAssign" | "StarAssign" | "SlashAssign" | "PercentAssign"
    | "XorAssign" | "AmpAssign" | "PipeAssign" | "And" | "Or" | "Coalesce" | "Question"
    | "Bang" | "Equal" | "NotEqual" | "Arrow" | "Assign" | "Integer" | "Float" | "String"
    | "End" | "Error" | "Other";

export type Expectation = TokenKind | "Statement" | "From" | "BindingName" | "Result" | "Type" | "Expression" | "CatchOrFinally";
export type Production = "Try" | "Catch" | "Finally" | "Throw" | "Yield" | "Using" | "For" | "While" | "Break" | "Continue" | "Bound" | "Constraint" | "Interface" | "If" | "Local" | "Class" | "Decorator" | "ModuleList" | "Declaration" | "BindingName" | "Parameters" | "Result" | "Block" | "TypeAlias" | "Expression" | "Return" | "ExpressionStatement";

export function assignment(token: TokenKind): token is "Assign" | UpdateToken {
    if (token === "Assign" || token === "PlusAssign" || token === "MinusAssign" || token === "StarAssign"
        || token === "SlashAssign" || token === "PercentAssign" || token === "XorAssign" || token === "AmpAssign"
        || token === "PipeAssign" || token === "ShiftLeftAssign" || token === "ShiftRightAssign") {
        return true;
    }
    return false;
}
