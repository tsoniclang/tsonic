import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";

class Budget implements ImplicitlyCopyable {
    private readonly rank: uint32;

    constructor(rank: uint32) { this.rank = rank; }
    same(other: Budget): boolean { return this.rank === other.rank; }
}

class Activity implements ImplicitlyCopyable {
    private readonly rank: uint32;

    constructor(rank: uint32) { this.rank = rank; }
    same(other: Activity): boolean { return this.rank === other.rank; }
}

class SyntaxCharge implements ImplicitlyCopyable {
    readonly syntax: Activity;

    constructor(rank: uint32) { this.syntax = new Activity(rank); }
}

class SemanticCharge implements ImplicitlyCopyable {
    readonly semantic: Activity;

    constructor(rank: uint32) { this.semantic = new Activity(rank); }
}

class PassCharge implements ImplicitlyCopyable {
    readonly work: SemanticCharge;

    constructor(rank: uint32) { this.work = new SemanticCharge(rank); }
}

export type { Activity, Budget, PassCharge, SemanticCharge, SyntaxCharge };

export const budgetModules = new Budget(0);
export const budgetBytes = new Budget(1);
export const budgetNodes = new Budget(2);
export const budgetDiagnostics = new Budget(3);
export const budgetDepth = new Budget(4);
export const budgetWork = new Budget(5);
export const budgetInstances = new Budget(6);
export const budgetEvaluationSteps = new Budget(7);
export const budgetEvaluationFrames = new Budget(8);
export const budgetEvaluationBytes = new Budget(9);

export const chargeInventory = new Activity(0);
export const chargeDecode = new Activity(1);
export const chargeInterface = new SyntaxCharge(2);
export const chargeClass = new SyntaxCharge(3);
export const chargeDecorator = new SyntaxCharge(4);
export const chargeLink = new SyntaxCharge(5);
export const chargeModule = new SyntaxCharge(6);
export const chargeFunction = new SyntaxCharge(7);
export const chargeParameter = new SyntaxCharge(8);
export const chargeType = new SyntaxCharge(9);
export const chargeAlias = new SyntaxCharge(10);
export const chargeExpression = new SyntaxCharge(11);
export const chargeStatement = new SyntaxCharge(12);
export const chargeBinding = new PassCharge(13);
export const chargeHeaders = new PassCharge(14);
export const chargeBodies = new PassCharge(15);
export const chargePublication = new PassCharge(16);
export const chargeSpecialization = new SemanticCharge(17);
export const chargeConformance = new SemanticCharge(18);
export const chargeFlow = new SemanticCharge(19);
export const chargeAccess = new SemanticCharge(20);
export const chargeStorage = new SemanticCharge(21);
export const chargeConstant = new SemanticCharge(22);
export const chargeLiteral = new SemanticCharge(23);
export const chargeCandidate = new SemanticCharge(24);
export const chargeResolution = new SemanticCharge(25);
export const chargeDependency = new SemanticCharge(26);
export const chargeAlternatives = new SemanticCharge(27);
export const chargeOrdering = new SemanticCharge(28);
export const chargeSelection = new SemanticCharge(29);
export const chargeSubstitution = new SemanticCharge(30);
export const chargeRelation = new SemanticCharge(31);
