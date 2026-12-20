export type TokenKind = "Export" | "Function" | "Void" | "BooleanType" | "Word"
    | "LParen" | "RParen" | "Colon" | "LBrace" | "RBrace" | "Semicolon"
    | "End" | "Error" | "Other";

export type Expectation = TokenKind | "BindingName" | "Result";
export type Production = "Declaration" | "BindingName" | "Parameters" | "Result" | "Block";
