import { owners } from "../reader/client.mjs";
export { ModuleKey, ProjectLimits, ProjectRoot, SourceInput, SourceProject } from "../reader/client.mjs";

export const {
    Actions, Calculation, Charge, Closure, Components, Counter, DeclarationId, EntryId, Finding, Literal,
    ModuleId, ModulePaths, NodeId, NumericBits, OrderedPositions, PairIndex, ParameterList, PendingLiteral,
    Problems, References, Reports, Scanner, SourceCursor, Substitutions, Syntax, TextIndex, TypeId, TypeList,
    Types, Uint32Vector, UnitSource, actParameterCopy, actReturn, actString, admit, appendRow, attach, attached,
    bindProject, budgetBytes, budgetDiagnostics, budgetModules, budgetNodes, budgetWork, chargeDecode,
    chargeFunction, chargeInventory, chargeModule, checkBodies, chooseLeft, chooseRight, compareText, comparison,
    createAuthority, createFloatCodec, createList, decodeSource, domainFloat32, domainFloat64, domainInt16,
    domainInt32, domainInt64, domainInt8, domainUInt16, domainUInt32, domainUInt64, domainUInt8, encodeLiteral,
    exitNormal, exitReturn, faultConversionRange, faultOverflow, faultShiftRange, faultZeroDivisor, finish, fits,
    formAdd, formArrow, formArrowParameter, formBindingName, formBlock, formCall, formConditional, formFor,
    formFunction, formFunctionType, formGreater, formGroupedExpression, formIf, formIndex, formInterface,
    formLess, formLessEqual, formLink, formLogicalAnd, formMember, formModule, formModuleConstant,
    formOriginField, formOriginMap, formPlusAssign, formRequirement, formReturn, formShiftLeft, formShiftRight,
    formTrueLiteral, formTypeApplication, formTypeArguments, formTypeLink, formUnaryMinus, formUnionType,
    formValueName, formVoidType, inspect, inspectCredential, isLeft, isUint32, issueCredential, issueSYN03,
    kindBoolean, kindGuard, kindInt16, kindInt32, kindInt8, kindNever, kindString, kindVoid, leftValue,
    modeChecked, modeIEEE, modeWrapping, mutablePassing, newSpan, opAdd, opBitAnd, opBitOr, opBitXor,
    opComplement, opDivide, opGreater, opGreaterEqual, opLess, opLessEqual, opMultiply, opNegate, opRemainder,
    opShiftLeft, opShiftRight, opSubtract, packFloat, parseModule, policy, present, protect, readLiteral,
    readPassing, resolveHeaders, rightValue, rowCount, selectApplication, selectRoots, shift, takeLeft, tokenName,
    typeName, unitRejection, unpackFloat, useKind, validLabel, validate,
} = owners;
