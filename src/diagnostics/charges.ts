import type { ImplicitlyCopyable } from "../platform/core.js";
import type { Dimension, Operation } from "../platform/vocabulary.js";

class Budget implements ImplicitlyCopyable {
    readonly name: Dimension;

    constructor(name: Dimension) { this.name = name; }
    same(other: Budget): boolean { return this.name === other.name; }
}

class Activity implements ImplicitlyCopyable {
    readonly name: Operation;

    constructor(name: Operation) { this.name = name; }
}

class SyntaxCharge implements ImplicitlyCopyable {
    readonly syntax: Activity;

    constructor(name: Operation) { this.syntax = new Activity(name); }
}

class SemanticCharge implements ImplicitlyCopyable {
    readonly semantic: Activity;

    constructor(name: Operation) { this.semantic = new Activity(name); }
}

class PassCharge implements ImplicitlyCopyable {
    readonly work: SemanticCharge;

    constructor(name: Operation) { this.work = new SemanticCharge(name); }
}

export type { Activity, Budget, PassCharge, SemanticCharge, SyntaxCharge };

export const budgetModules = new Budget("modules");
export const budgetBytes = new Budget("bytes");
export const budgetNodes = new Budget("nodes");
export const budgetDiagnostics = new Budget("diagnostics");
export const budgetDepth = new Budget("depth");
export const budgetWork = new Budget("work");
export const budgetInstances = new Budget("instances");
export const budgetEvaluationSteps = new Budget("evaluationSteps");
export const budgetEvaluationFrames = new Budget("evaluationFrames");
export const budgetEvaluationBytes = new Budget("evaluationBytes");

export const chargeInterface = new SyntaxCharge("interface");
export const chargeClass = new SyntaxCharge("class");
export const chargeDecorator = new SyntaxCharge("decorator");
export const chargeLink = new SyntaxCharge("link");
export const chargeModule = new SyntaxCharge("module");
export const chargeFunction = new SyntaxCharge("function");
export const chargeParameter = new SyntaxCharge("parameter");
export const chargeType = new SyntaxCharge("type");
export const chargeAlias = new SyntaxCharge("alias");
export const chargeExpression = new SyntaxCharge("expression");
export const chargeStatement = new SyntaxCharge("statement");

export const chargeBinding = new PassCharge("binding");
export const chargeHeaders = new PassCharge("headers");
export const chargeBodies = new PassCharge("bodies");
export const chargePublication = new PassCharge("publication");

export const chargeSpecialization = new SemanticCharge("specialization");
export const chargeConformance = new SemanticCharge("conformance");
export const chargeFlow = new SemanticCharge("flow");
export const chargeAccess = new SemanticCharge("access");
export const chargeStorage = new SemanticCharge("storage");
export const chargeConstant = new SemanticCharge("constant");
export const chargeLiteral = new SemanticCharge("literal");
export const chargeCandidate = new SemanticCharge("candidate");
export const chargeResolution = new SemanticCharge("resolution");
export const chargeDependency = new SemanticCharge("dependency");
export const chargeAlternatives = new SemanticCharge("alternatives");
export const chargeOrdering = new SemanticCharge("ordering");
export const chargeSelection = new SemanticCharge("selection");
export const chargeSubstitution = new SemanticCharge("substitution");
export const chargeRelation = new SemanticCharge("relation");
