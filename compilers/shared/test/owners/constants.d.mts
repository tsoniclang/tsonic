import type {
    ArithmeticPolicy,
    Budget,
    CopyRequirement,
    DiagnosticCode,
    Fault,
    Kind,
    NumericDomain,
    NumericOperator,
    PassingMode,
    Activity,
} from "./client.mjs";

export const budgetBytes: Budget;
export const budgetDiagnostics: Budget;
export const budgetModules: Budget;
export const budgetNodes: Budget;
export const budgetWork: Budget;
export const chargeFunction: Activity;
export const chargeModule: Activity;
export const domainFloat16: NumericDomain;
export const domainBFloat16: NumericDomain;
export const domainFloat32: NumericDomain;
export const domainFloat64: NumericDomain;
export const domainInt16: NumericDomain;
export const domainInt32: NumericDomain;
export const domainInt64: NumericDomain;
export const domainInt8: NumericDomain;
export const domainUInt16: NumericDomain;
export const domainUInt32: NumericDomain;
export const domainUInt64: NumericDomain;
export const domainUInt8: NumericDomain;
export const explicitCopy: CopyRequirement;
export const faultConversionRange: Fault;
export const faultShiftRange: Fault;
export const faultZeroDivisor: Fault;
export const implicitCopy: CopyRequirement;
export const issueSYN03: DiagnosticCode;
export const kindAbsence: Kind;
export const kindBoolean: Kind;
export const kindList: Kind;
export const kindInt16: Kind;
export const kindInt32: Kind;
export const kindInt8: Kind;
export const kindNever: Kind;
export const kindNominal: Kind;
export const kindString: Kind;
export const kindVoid: Kind;
export const modeIEEE: ArithmeticPolicy;
export const modeTarget: ArithmeticPolicy;
export const modeWrapping: ArithmeticPolicy;
export const mutablePassing: PassingMode;
export const opAdd: NumericOperator;
export const opBitAnd: NumericOperator;
export const opBitOr: NumericOperator;
export const opBitXor: NumericOperator;
export const opComplement: NumericOperator;
export const opDivide: NumericOperator;
export const opGreater: NumericOperator;
export const opGreaterEqual: NumericOperator;
export const opLess: NumericOperator;
export const opLessEqual: NumericOperator;
export const opMultiply: NumericOperator;
export const opNegate: NumericOperator;
export const opRemainder: NumericOperator;
export const opPower: NumericOperator;
export const opShiftRightUnsigned: NumericOperator;
export const opShiftLeft: NumericOperator;
export const opShiftRight: NumericOperator;
export const opSubtract: NumericOperator;
export const readPassing: PassingMode;
