import type { BinaryOperatorOf, CompoundAssignmentOperatorOf, PrefixOperatorOf, ShortCircuitOperatorOf } from "./contract.js";

export const binaryOperatorOf: BinaryOperatorOf = token => {
  switch (token) {
    case "PlusToken": case "PlusEqualsToken": return "+";
    case "MinusToken": case "MinusEqualsToken": return "-";
    case "AsteriskToken": case "AsteriskEqualsToken": return "*";
    case "SlashToken": case "SlashEqualsToken": return "/";
    case "PercentToken": case "PercentEqualsToken": return "%";
    case "AsteriskAsteriskToken": case "AsteriskAsteriskEqualsToken": return "**";
    case "AmpersandToken": case "AmpersandEqualsToken": return "&";
    case "BarToken": case "BarEqualsToken": return "|";
    case "CaretToken": case "CaretEqualsToken": return "^";
    case "LessThanLessThanToken": case "LessThanLessThanEqualsToken": return "<<";
    case "GreaterThanGreaterThanToken": case "GreaterThanGreaterThanEqualsToken": return ">>";
    case "GreaterThanGreaterThanGreaterThanToken": case "GreaterThanGreaterThanGreaterThanEqualsToken": return ">>>";
    case "LessThanToken": return "<";
    case "LessThanEqualsToken": return "<=";
    case "GreaterThanToken": return ">";
    case "GreaterThanEqualsToken": return ">=";
    case "EqualsEqualsToken": return "==";
    case "ExclamationEqualsToken": return "!=";
    case "EqualsEqualsEqualsToken": return "===";
    case "ExclamationEqualsEqualsToken": return "!==";
    case "InKeyword": return "in";
    case "InstanceOfKeyword": return "instanceof";
    case "QuestionQuestionToken": case "AmpersandAmpersandToken": case "BarBarToken": case "EqualsToken": case "BarBarEqualsToken": case "AmpersandAmpersandEqualsToken": case "QuestionQuestionEqualsToken": case "CommaToken": return null;
  }
};

export const compoundAssignmentOperatorOf: CompoundAssignmentOperatorOf = token => {
  switch (token) {
    case "PlusEqualsToken": case "MinusEqualsToken": case "AsteriskEqualsToken": case "AsteriskAsteriskEqualsToken":
    case "SlashEqualsToken": case "PercentEqualsToken": case "AmpersandEqualsToken": case "BarEqualsToken":
    case "CaretEqualsToken": case "LessThanLessThanEqualsToken": case "GreaterThanGreaterThanEqualsToken":
    case "GreaterThanGreaterThanGreaterThanEqualsToken":
      return binaryOperatorOf(token);
    default: return null;
  }
};

export const shortCircuitOperatorOf: ShortCircuitOperatorOf = (token, role) => {
  if (role === "assignment") {
    return token === "AmpersandAmpersandEqualsToken" ? "and" : token === "BarBarEqualsToken" ? "or"
      : token === "QuestionQuestionEqualsToken" ? "coalesce" : null;
  }
  return token === "AmpersandAmpersandToken" ? "and" : token === "BarBarToken" ? "or" : token === "QuestionQuestionToken" ? "coalesce" : null;
};

export const prefixOperatorOf: PrefixOperatorOf = token => {
  switch (token) {
    case "PlusToken": return "+";
    case "MinusToken": return "-";
    case "ExclamationToken": return "!";
    case "TildeToken": return "~";
    case "PlusPlusToken": return "++";
    case "MinusMinusToken": return "--";
  }
};
