import {
    AssignmentOperator,
    simpleAssignment,
    plusAssign,
    minusAssign,
    starAssign,
    slashAssign,
    percentAssign,
    xorAssign,
    ampAssign,
    pipeAssign,
    shiftLeftAssign,
    shiftRightAssign,
    shiftRightUnsignedAssign,
    powerAssign,
    coalesceAssign,
    andAssign,
    orAssign,
} from "./operation-roles.js";
import {
    type Terminal,
    tokenAssign,
    tokenPlusAssign,
    tokenMinusAssign,
    tokenStarAssign,
    tokenSlashAssign,
    tokenPercentAssign,
    tokenXorAssign,
    tokenAmpAssign,
    tokenPipeAssign,
    tokenShiftLeftAssign,
    tokenShiftRightAssign,
    tokenShiftRightUnsignedAssign,
    tokenPowerAssign,
    tokenCoalesceAssign,
    tokenAndAssign,
    tokenOrAssign,
    tokenIncrement,
    tokenDecrement,
} from "./terminals.js";

export function assignment(token: Terminal): AssignmentOperator | null {
    if (token.same(tokenAssign)) {
        return simpleAssignment;
    }
    if (token.same(tokenPlusAssign)) {
        return plusAssign;
    }
    if (token.same(tokenMinusAssign)) {
        return minusAssign;
    }
    if (token.same(tokenStarAssign)) {
        return starAssign;
    }
    if (token.same(tokenSlashAssign)) {
        return slashAssign;
    }
    if (token.same(tokenPercentAssign)) {
        return percentAssign;
    }
    if (token.same(tokenXorAssign)) {
        return xorAssign;
    }
    if (token.same(tokenAmpAssign)) {
        return ampAssign;
    }
    if (token.same(tokenPipeAssign)) {
        return pipeAssign;
    }
    if (token.same(tokenShiftLeftAssign)) {
        return shiftLeftAssign;
    }
    if (token.same(tokenShiftRightAssign)) {
        return shiftRightAssign;
    }
    if (token.same(tokenShiftRightUnsignedAssign)) {
        return shiftRightUnsignedAssign;
    }
    if (token.same(tokenPowerAssign)) {
        return powerAssign;
    }
    if (token.same(tokenCoalesceAssign)) {
        return coalesceAssign;
    }
    if (token.same(tokenAndAssign)) {
        return andAssign;
    }
    if (token.same(tokenOrAssign)) {
        return orAssign;
    }
    return null;
}

// `??=`, `&&=` and `||=`.
export function settles(role: AssignmentOperator): boolean {
    return role.same(coalesceAssign) || role.same(andAssign) || role.same(orAssign);
}

// `++` and `--` are `+= 1` and `-= 1`.
export function stepping(token: Terminal): AssignmentOperator | null {
    if (token.same(tokenIncrement)) {
        return plusAssign;
    }
    return token.same(tokenDecrement) ? minusAssign : null;
}
