import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const root = JSON.parse(await readFile(".temp/owners.json", "utf8"));
const { owners } = await import(pathToFileURL(join(root, "views.mjs")));

export const {
    AnalysisLimits, Check, EvaluationLimits, ModuleKey, ProjectLimits, SourceLimits, addModule, addRoot, createProject, limitAnalysis, limitEvaluation, limitSource, mapModule, nameModule,
    describeModule, declareItem, declareType, declareMember, referTo, passOn, omitItem, omittedInput, omittedKind, nameItems, nameItem, stateFact, stateWrites,
    stateCalls, stateRequires, stateThread, stateText, stateNumber, stateTruth,
    PrerequisiteAnswer, arithmeticFails, conversionFails, numericTerm, unaryFails, Calculation, Catalog, Charge, Closure, Components, Counter, DeclarationId, Extents, Finding, Items, Literal, MadePlaces, MadeTexts, ModuleId,
    NodeId, NumericBits, NumericConversion, NumericOperation, OrderedPositions, PairIndex, ParameterList, Problems, RecordFields, Reports, Scanner,
    SourceCursor, Substitutions, Syntax, TextIndex, TypeId, TypeList, Types, Uint32Vector, UnitSource, Admitted, admitLimits,
    appendRow, bindProject, budgetBytes, budgetDiagnostics, budgetModules, budgetNodes,
    budgetWork, chargeFunction, chargeModule, comparison,
    createFloatCodec, createList, decodeSource, domainFloat32, domainFloat64, domainInt16,
    domainInt32, domainInt64, domainInt8, domainUInt16, domainUInt32, domainUInt64, domainUInt8,
    encodeLiteral, explicitCopy, exported, faultConversionRange, faultOverflow, faultShiftRange, faultZeroDivisor, fits, implicitCopy,
    identifierPart, identifierStart, isLeft, isUint32, lowerText, upperText, issueSYN03, kindBoolean, kindGuard, kindInt16,
    kindInt32, kindInt8, kindNever, kindShared, kindString, kindVoid, leftValue, modeChecked, modeIEEE, modeWrapping,
    mutablePassing, newSpan, opAdd, opBitAnd, opBitOr, opBitXor, opComplement, opDivide, opGreater,
    opGreaterEqual, opLess, opLessEqual, opMultiply, opNegate, opPower, opRemainder, opShiftLeft, opShiftRight, opShiftRightUnsigned,
    opSubtract, packFloat, parseModule, policy, readLiteral, readPassing, readPattern, resolveHeaders, placeItems, prepareShape, shapeField, hasShape, membersWithShape,
    rightValue, rowCount, shift, supportsCopy, tokenName, typeName, unitRejection, unpackFloat,
    validLabel,
} = owners;
