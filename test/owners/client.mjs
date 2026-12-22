import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const root = JSON.parse(await readFile(".temp/owners.json", "utf8"));
const { owners } = await import(pathToFileURL(join(root, "views.mjs")));

export const {
    AnalysisLimits, Check, EvaluationLimits, ModuleKey, ProjectLimits, SourceLimits, addContract, addModule, addOperation,
    addParameter, addRoot, createProject, limitAnalysis, limitEvaluation, limitSource, mapModule, nameModule, requireCondition,
    requireObligation,
    PrerequisiteAnswer, arithmeticFails, conversionFails, numericTerm, unaryFails, Calculation, Charge, Closure, Components, Counter, DeclarationId, Finding, Literal, ModuleId,
    ModulePaths, NodeId, NumericBits, NumericConversion, NumericOperation, OrderedPositions, PairIndex, ParameterList, Problems, Reports, Scanner,
    SourceCursor, Substitutions, Syntax, TextIndex, TypeId, TypeList, Types, Uint32Vector, UnitSource, admit,
    appendRow, attach, attached, bindProject, budgetBytes, budgetDiagnostics, budgetModules, budgetNodes,
    budgetWork, chargeFunction, chargeModule, chooseLeft, chooseRight, compareText, comparison,
    createAuthority, createFloatCodec, createList, decodeSource, domainFloat32, domainFloat64, domainInt16,
    domainInt32, domainInt64, domainInt8, domainUInt16, domainUInt32, domainUInt64, domainUInt8,
    encodeLiteral, exported, faultConversionRange, faultOverflow, faultShiftRange, faultZeroDivisor, fits, inspect,
    inspectCredential, isLeft, isUint32, issueCredential, issueSYN03, kindBoolean, kindGuard, kindInt16,
    kindInt32, kindInt8, kindNever, kindString, kindVoid, leftValue, modeChecked, modeIEEE, modeWrapping,
    mutablePassing, newSpan, opAdd, opBitAnd, opBitOr, opBitXor, opComplement, opDivide, opGreater,
    opGreaterEqual, opLess, opLessEqual, opMultiply, opNegate, opRemainder, opShiftLeft, opShiftRight,
    opSubtract, packFloat, parseModule, policy, present, protect, readLiteral, readPassing, resolveHeaders,
    rightValue, rowCount, selectRoots, shift, takeLeft, tokenName, typeName, unitRejection, unpackFloat,
    validLabel,
} = owners;
