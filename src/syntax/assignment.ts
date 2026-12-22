import { AssignmentOperator, simpleAssignment, plusAssign, minusAssign, starAssign, slashAssign,
    percentAssign, xorAssign, ampAssign, pipeAssign, shiftLeftAssign, shiftRightAssign } from "./operation-roles.js";
import { type Terminal, tokenAssign, tokenPlusAssign, tokenMinusAssign, tokenStarAssign, tokenSlashAssign,
    tokenPercentAssign, tokenXorAssign, tokenAmpAssign, tokenPipeAssign, tokenShiftLeftAssign,
    tokenShiftRightAssign } from "./terminals.js";

export function assignment(token: Terminal): AssignmentOperator | null {
    if (token.same(tokenAssign)) return simpleAssignment;
    if (token.same(tokenPlusAssign)) return plusAssign;
    if (token.same(tokenMinusAssign)) return minusAssign;
    if (token.same(tokenStarAssign)) return starAssign;
    if (token.same(tokenSlashAssign)) return slashAssign;
    if (token.same(tokenPercentAssign)) return percentAssign;
    if (token.same(tokenXorAssign)) return xorAssign;
    if (token.same(tokenAmpAssign)) return ampAssign;
    if (token.same(tokenPipeAssign)) return pipeAssign;
    if (token.same(tokenShiftLeftAssign)) return shiftLeftAssign;
    if (token.same(tokenShiftRightAssign)) return shiftRightAssign;
    return null;
}
