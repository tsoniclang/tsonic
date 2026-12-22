import { Error, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";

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

export class Token implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 55) throw new Error("Unknown token");
        this.code = code;
    }

    same(other: Token): boolean { return this.code === other.code; }
}

export const tokenAssign = new Token(0);
export const tokenPlusAssign = new Token(1);
export const tokenMinusAssign = new Token(2);
export const tokenStarAssign = new Token(3);
export const tokenSlashAssign = new Token(4);
export const tokenPercentAssign = new Token(5);
export const tokenXorAssign = new Token(6);
export const tokenAmpAssign = new Token(7);
export const tokenPipeAssign = new Token(8);
export const tokenShiftLeftAssign = new Token(9);
export const tokenShiftRightAssign = new Token(10);
export const tokenInteger = new Token(11);
export const tokenFloat = new Token(12);
export const tokenExport = new Token(13);
export const tokenFunction = new Token(14);
export const tokenVoid = new Token(15);
export const tokenBooleanType = new Token(16);
export const tokenWord = new Token(17);
export const tokenLParen = new Token(18);
export const tokenRParen = new Token(19);
export const tokenColon = new Token(20);
export const tokenLBrace = new Token(21);
export const tokenRBrace = new Token(22);
export const tokenSemicolon = new Token(23);
export const tokenLBracket = new Token(24);
export const tokenRBracket = new Token(25);
export const tokenAt = new Token(26);
export const tokenComma = new Token(27);
export const tokenDot = new Token(28);
export const tokenLess = new Token(29);
export const tokenGreater = new Token(30);
export const tokenTilde = new Token(31);
export const tokenLessEqual = new Token(32);
export const tokenGreaterEqual = new Token(33);
export const tokenShiftLeft = new Token(34);
export const tokenShiftRight = new Token(35);
export const tokenPlus = new Token(36);
export const tokenMinus = new Token(37);
export const tokenStar = new Token(38);
export const tokenSlash = new Token(39);
export const tokenPercent = new Token(40);
export const tokenXor = new Token(41);
export const tokenAmp = new Token(42);
export const tokenPipe = new Token(43);
export const tokenAnd = new Token(44);
export const tokenOr = new Token(45);
export const tokenCoalesce = new Token(46);
export const tokenQuestion = new Token(47);
export const tokenBang = new Token(48);
export const tokenEqual = new Token(49);
export const tokenNotEqual = new Token(50);
export const tokenArrow = new Token(51);
export const tokenString = new Token(52);
export const tokenEnd = new Token(53);
export const tokenError = new Token(54);
export const tokenOther = new Token(55);

export function assignment(token: Token): AssignmentToken | null {
    if (token.same(tokenAssign)) return "Assign";
    if (token.same(tokenPlusAssign)) return "PlusAssign";
    if (token.same(tokenMinusAssign)) return "MinusAssign";
    if (token.same(tokenStarAssign)) return "StarAssign";
    if (token.same(tokenSlashAssign)) return "SlashAssign";
    if (token.same(tokenPercentAssign)) return "PercentAssign";
    if (token.same(tokenXorAssign)) return "XorAssign";
    if (token.same(tokenAmpAssign)) return "AmpAssign";
    if (token.same(tokenPipeAssign)) return "PipeAssign";
    if (token.same(tokenShiftLeftAssign)) return "ShiftLeftAssign";
    if (token.same(tokenShiftRightAssign)) return "ShiftRightAssign";
    return null;
}

export function tokenName(token: Token): TokenKind {
    if (token.same(tokenInteger)) return "Integer";
    if (token.same(tokenFloat)) return "Float";
    if (token.same(tokenExport)) return "Export";
    if (token.same(tokenFunction)) return "Function";
    if (token.same(tokenVoid)) return "Void";
    if (token.same(tokenBooleanType)) return "BooleanType";
    if (token.same(tokenWord)) return "Word";
    if (token.same(tokenLParen)) return "LParen";
    if (token.same(tokenRParen)) return "RParen";
    if (token.same(tokenColon)) return "Colon";
    if (token.same(tokenLBrace)) return "LBrace";
    if (token.same(tokenRBrace)) return "RBrace";
    if (token.same(tokenSemicolon)) return "Semicolon";
    if (token.same(tokenLBracket)) return "LBracket";
    if (token.same(tokenRBracket)) return "RBracket";
    if (token.same(tokenAt)) return "At";
    if (token.same(tokenComma)) return "Comma";
    if (token.same(tokenDot)) return "Dot";
    if (token.same(tokenLess)) return "Less";
    if (token.same(tokenGreater)) return "Greater";
    if (token.same(tokenTilde)) return "Tilde";
    if (token.same(tokenLessEqual)) return "LessEqual";
    if (token.same(tokenGreaterEqual)) return "GreaterEqual";
    if (token.same(tokenShiftLeft)) return "ShiftLeft";
    if (token.same(tokenShiftRight)) return "ShiftRight";
    if (token.same(tokenPlus)) return "Plus";
    if (token.same(tokenMinus)) return "Minus";
    if (token.same(tokenStar)) return "Star";
    if (token.same(tokenSlash)) return "Slash";
    if (token.same(tokenPercent)) return "Percent";
    if (token.same(tokenXor)) return "Xor";
    if (token.same(tokenAmp)) return "Amp";
    if (token.same(tokenPipe)) return "Pipe";
    if (token.same(tokenAnd)) return "And";
    if (token.same(tokenOr)) return "Or";
    if (token.same(tokenCoalesce)) return "Coalesce";
    if (token.same(tokenQuestion)) return "Question";
    if (token.same(tokenBang)) return "Bang";
    if (token.same(tokenEqual)) return "Equal";
    if (token.same(tokenNotEqual)) return "NotEqual";
    if (token.same(tokenArrow)) return "Arrow";
    if (token.same(tokenString)) return "String";
    if (token.same(tokenEnd)) return "End";
    if (token.same(tokenError)) return "Error";
    if (token.same(tokenOther)) return "Other";
    const update = assignment(token);
    if (update !== null) return update;
    throw new Error("Missing token name");
}
