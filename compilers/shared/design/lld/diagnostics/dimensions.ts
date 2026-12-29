/** [lld]
 * Data and work: Names of dimensions and chargeable operations
 * Excludes: counters
 */

import { design } from "../design.js";
import type { ImplicitlyCopyable } from "../platform/core.js";
import type { Dimension, Operation } from "../platform/vocabulary.js";

class Budget implements ImplicitlyCopyable {
    readonly name: Dimension;

    constructor(name: Dimension) {
        this.name = name;
    }
    same(other: Budget): boolean {
        design();
    }
}

class Activity implements ImplicitlyCopyable {
    readonly name: Operation;

    constructor(name: Operation) {
        this.name = name;
    }
}

export type { Activity, Budget };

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

export const chargeInterface = new Activity("interface");
export const chargeClass = new Activity("class");
export const chargeDecorator = new Activity("decorator");
export const chargeLink = new Activity("link");
export const chargeModule = new Activity("module");
export const chargeFunction = new Activity("function");
export const chargeParameter = new Activity("parameter");
export const chargeType = new Activity("type");
export const chargeAlias = new Activity("alias");
export const chargeExpression = new Activity("expression");
export const chargeStatement = new Activity("statement");

export const chargeBinding = new Activity("binding");
export const chargeHeaders = new Activity("headers");
export const chargeBodies = new Activity("bodies");
export const chargePublication = new Activity("publication");

export const chargeSpecialization = new Activity("specialization");
export const chargeConformance = new Activity("conformance");
export const chargeFlow = new Activity("flow");
export const chargeAccess = new Activity("access");
export const chargeStorage = new Activity("storage");
export const chargeLiteral = new Activity("literal");
export const chargeCandidate = new Activity("candidate");
export const chargeResolution = new Activity("resolution");
export const chargeDependency = new Activity("dependency");
export const chargeAlternatives = new Activity("alternatives");
export const chargeOrdering = new Activity("ordering");
export const chargeSelection = new Activity("selection");
export const chargeSubstitution = new Activity("substitution");
export const chargeRelation = new Activity("relation");
