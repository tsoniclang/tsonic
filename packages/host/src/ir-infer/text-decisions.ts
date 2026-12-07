import { createDataSchemas } from "./text-data.js";
import { createContributionsSchemas } from "./text-contributions.js";
import { createEvidenceSchemas } from "./text-evidence.js";
import { createErrorSchemas } from "./text-errors.js";
import type { ErrorSchemas } from "./text-errors.js";
import type { ErrorValue } from "../diag/contract.js";
import type { IteratorCallDecision, IteratorDecision, NarrowedRefinement } from "./contract.js";
import { createCaptureValuesSchemas } from "./text-capture-values.js";
import { createPointersSchemas } from "./text-pointers.js";
import { createCapturesSchemas } from "./text-captures.js";
import { createConstraintsSchemas } from "./text-constraints.js";
import { createDecisionValuesSchemas } from "./text-decision-values.js";
import { createRuleInputsSchemas } from "./text-rule-inputs.js";
import { createInvocationsSchemas } from "./text-invocations.js";
import { createOperationsSchemas } from "./text-operations.js";
import type { ApplicationDecision, AtomicContribution, BodyTyping, BoundCheckOutcome, ClassConstructionDecision, ClosureDecision, Constraint, ConstraintDecision, ConstraintSet, ConstructorInvocation, ContributionKey, DeferredDecision, DischargeProof, EmbeddingDecision, FinalVariable, InferenceGroup, InferenceVariable, MemberDecision, OperationDecision, RecordedCheck, RefinementDecision, RuleOutcome, Solution, SolvedConstraint, VariableBound } from "./contract.js";
import type { CaptureValuesSchemas } from "./text-capture-values.js";
import type { ConstraintsSchemas } from "./text-constraints.js";
import type { ContributionsSchemas } from "./text-contributions.js";
import { arraySchema, enumSchema, nullableSchema, recordSchema, unionSchema } from "./text-data.js";
import type { DataSchemas } from "./text-data.js";
import type { DecisionValuesSchemas } from "./text-decision-values.js";
import type { EvidenceSchemas } from "./text-evidence.js";
import type { InvocationsSchemas } from "./text-invocations.js";
import type { OperationsSchemas } from "./text-operations.js";
import type { TyId } from "../ids/contract.js";
import type { AppliedClassBase, ConstructionExecution, IndexDecision, InferenceCandidateList, InheritedConstructorStep } from "./contract.js";
import type { LiteralValue, MemberKey, MemberOrigin, TypeComponent, TypeEvidence } from "../ir-types/contract.js";
import type { RecordSchema, Staged } from "./text-data.js";
import type { Schema } from "./text-data.js";

export interface ProducerBoundRecord {
  readonly kind: "producer" | "demand";
  readonly contribution: ContributionKey;
  readonly variable: number;
  readonly value: TypeEvidence;
  readonly error: ErrorValue | null;
}

export interface DemandBoundRecord {
  readonly kind: "producer" | "demand";
  readonly contribution: ContributionKey;
  readonly variable: number;
  readonly value: TypeEvidence;
  readonly error: ErrorValue | null;
}

export interface SatisfiedCheckRecord {
  readonly kind: "satisfied";
  readonly embedding: EmbeddingDecision;
}

export interface RefusedCheckRecord {
  readonly kind: "refused";
  readonly reason: "signature-use-demand" | "conflicting-destinations" | "accumulator-widening" | "binder-constraint" | "literal-inexact";
}

export interface EqualityDecisionRecord {
  readonly kind: "eq";
  readonly equivalent: boolean;
}

export interface FlowDecisionRecord {
  readonly kind: "flow" | "literal";
  readonly embedding: EmbeddingDecision;
}

export interface LiteralDecisionRecord {
  readonly kind: "flow" | "literal";
  readonly embedding: EmbeddingDecision;
}

export interface MemberConstraintDecisionRecord {
  readonly kind: "member";
  readonly member: MemberDecision;
  readonly refinement: NarrowedRefinement | null;
}

export interface IndexConstraintDecisionRecord {
  readonly kind: "index";
  readonly index: IndexDecision;
}

export interface CallDecisionRecord {
  readonly kind: "call";
  readonly application: ApplicationDecision;
  readonly operation: RuleOutcome<OperationDecision> | null;
}

export interface ConstructDecisionRecord {
  readonly kind: "construct";
  readonly construction: ClassConstructionDecision;
}

export interface OperatorConstraintDecisionRecord {
  readonly kind: "op" | "construct-literal" | "protocol";
  readonly operation: OperationDecision;
}

export interface ConstructionDecisionRecord {
  readonly kind: "op" | "construct-literal" | "protocol";
  readonly operation: OperationDecision;
}

export interface ProtocolDecisionRecord {
  readonly kind: "op" | "construct-literal" | "protocol";
  readonly operation: OperationDecision;
}

export interface RefinementConstraintDecisionRecord {
  readonly kind: "refine";
  readonly refinement: RefinementDecision;
}

export interface DischargeDecisionRecord {
  readonly kind: "discharge";
  readonly proof: DischargeProof;
}

export interface DefaultDecisionRecord {
  readonly kind: "default";
  readonly type: TyId;
}

export interface ClosureConstraintDecisionRecord {
  readonly kind: "closure";
  readonly closure: ClosureDecision;
}

export interface DeferredConstraintDecisionRecord {
  readonly kind: "deferred";
  readonly deferred: DeferredDecision;
}

export type TextRoot =
  | { readonly kind: "ConstraintSet"; readonly value: ConstraintSet }
  | { readonly kind: "AtomicContribution"; readonly value: AtomicContribution }
  | { readonly kind: "InferenceGroup"; readonly value: InferenceGroup }
  | { readonly kind: "Solution"; readonly value: Solution }
  | { readonly kind: "MemberKey"; readonly value: MemberKey }
  | { readonly kind: "MemberOrigin"; readonly value: MemberOrigin }
  | { readonly kind: "LiteralValue"; readonly value: LiteralValue }
  | { readonly kind: "InferenceVariable"; readonly value: InferenceVariable }
  | { readonly kind: "InferenceCandidateList"; readonly value: InferenceCandidateList }
  | { readonly kind: "TypeEvidence"; readonly value: TypeEvidence }
  | { readonly kind: "Constraint"; readonly value: Constraint }
  | { readonly kind: "FinalVariable"; readonly value: FinalVariable }
  | { readonly kind: "SolvedConstraint"; readonly value: SolvedConstraint }
  | { readonly kind: "RecordedCheck"; readonly value: RecordedCheck }
  | { readonly kind: "BodyTyping"; readonly value: BodyTyping }
  | { readonly kind: "TypeComponent"; readonly value: TypeComponent };

export interface DecisionsSchemas {
  readonly solutionSchema: RecordSchema<Solution>;
  readonly finalVariableSchema: RecordSchema<FinalVariable>;
  readonly solvedConstraintSchema: RecordSchema<SolvedConstraint>;
  readonly recordedCheckSchema: RecordSchema<RecordedCheck>;
  readonly variableBoundSchema: RecordSchema<VariableBound>;
  readonly producerBoundSchema: RecordSchema<ProducerBoundRecord>;
  readonly demandBoundSchema: RecordSchema<DemandBoundRecord>;
  readonly boundCheckOutcomeSchema: RecordSchema<BoundCheckOutcome>;
  readonly satisfiedCheckSchema: RecordSchema<SatisfiedCheckRecord>;
  readonly refusedCheckSchema: RecordSchema<RefusedCheckRecord>;
  readonly boundRefusalSchema: Schema<"accumulator-widening" | "binder-constraint" | "conflicting-destinations" | "literal-inexact" | "signature-use-demand">;
  readonly bodyTypingSchema: RecordSchema<BodyTyping>;
  readonly constraintDecisionSchema: RecordSchema<ConstraintDecision>;
  readonly equalityDecisionSchema: RecordSchema<EqualityDecisionRecord>;
  readonly flowDecisionSchema: RecordSchema<FlowDecisionRecord>;
  readonly literalDecisionSchema: RecordSchema<LiteralDecisionRecord>;
  readonly memberConstraintDecisionSchema: RecordSchema<MemberConstraintDecisionRecord>;
  readonly indexConstraintDecisionSchema: RecordSchema<IndexConstraintDecisionRecord>;
  readonly callDecisionSchema: RecordSchema<CallDecisionRecord>;
  readonly constructDecisionSchema: RecordSchema<ConstructDecisionRecord>;
  readonly operatorConstraintDecisionSchema: RecordSchema<OperatorConstraintDecisionRecord>;
  readonly constructionDecisionSchema: RecordSchema<ConstructionDecisionRecord>;
  readonly protocolDecisionSchema: RecordSchema<ProtocolDecisionRecord>;
  readonly refinementConstraintDecisionSchema: RecordSchema<RefinementConstraintDecisionRecord>;
  readonly dischargeDecisionSchema: RecordSchema<DischargeDecisionRecord>;
  readonly defaultDecisionSchema: RecordSchema<DefaultDecisionRecord>;
  readonly closureConstraintDecisionSchema: RecordSchema<ClosureConstraintDecisionRecord>;
  readonly deferredConstraintDecisionSchema: RecordSchema<DeferredConstraintDecisionRecord>;
  readonly constraintSetSchema: RecordSchema<ConstraintSet>;
  readonly inferenceGroupSchema: RecordSchema<InferenceGroup>;
  readonly atomicContributionSchema: RecordSchema<AtomicContribution>;
  readonly stageRoot: (input: TextRoot) => Staged;
}

export function createDecisionsSchemas(captureValues: CaptureValuesSchemas, constraints: ConstraintsSchemas, contributions: ContributionsSchemas, data: DataSchemas, decisionValues: DecisionValuesSchemas, evidence: EvidenceSchemas, invocations: InvocationsSchemas, operations: OperationsSchemas, errors: ErrorSchemas): DecisionsSchemas {
  const { hirCallableEndpointSchema, hirCandidateListSchema } = captureValues;
  const { constraintSchema, constraintSetSchema, inferenceGroupSchema, inferenceVariableSchema } = constraints;
  const { atomicContributionSchema, constraintRefSchema, contributionKeySchema } = contributions;
  const { bindingVectorSchema, bodySchema, booleanSchema, groupSchema, itemNodeRefSchema, literalValueSchema, memberKeySchema, memberOriginSchema, nSchema, numberSchema, sigSchema, tSchema } = data;
  const { applicationDecisionSchema, checkFailureSchema, dischargeProofSchema, embeddingDecisionSchema, memberDecisionSchema, parameterMappingSchema, refinementDecisionSchema } = decisionValues;
  const { typeComponentSchema, typeEvidenceSchema } = evidence;
  const { deferredDecisionSchema } = invocations;
  const { captureRowSchema, closureDecisionSchema, operationDecisionSchema, operationOutcomeSchema } = operations;
  const errorValueSchema = errors.errorSchema;
  const errorDecisionSchema = recordSchema<{ readonly kind: "error"; readonly error: ErrorValue }>("ErrorDecision", "error", read => {
    const error = read("error", () => errorValueSchema, value => value.error);
    return { fields: [error], value: () => ({ kind: "error", error: error.value() }) };
  });
  const solutionSchema = recordSchema<Solution>("Solution", "Solution", read => {
    const group = read("group", () => groupSchema, value => value.group);
    const variables = read("variables", () => arraySchema(finalVariableSchema), value => value.variables);
    const constraints = read("constraints", () => arraySchema(solvedConstraintSchema), value => value.constraints);
    const checks = read("checks", () => arraySchema(recordedCheckSchema), value => value.checks);
    const bodies = read("bodies", () => arraySchema(bodyTypingSchema), value => value.bodies);
    return { fields: [group, variables, constraints, checks, bodies], value: () => ({ group: group.value(), variables: variables.value(), constraints: constraints.value(), checks: checks.value(), bodies: bodies.value() }) };
  });

  const finalVariableSchema = recordSchema<FinalVariable>("FinalVariable", "FinalVariable", read => {
    const variable = read("variable", () => numberSchema, value => value.variable);
    const value = read("value", () => typeEvidenceSchema, value => value.value);
    const error = read("error", () => nullableSchema(errorValueSchema), value => value.error);
    return { fields: [variable, value, error], value: () => ({ variable: variable.value(), value: value.value(), error: error.value() }) };
  });

  const solvedConstraintSchema = recordSchema<SolvedConstraint>("SolvedConstraint", "SolvedConstraint", read => {
    const constraint = read("constraint", () => constraintRefSchema, value => value.constraint);
    const decision = read("decision", () => constraintDecisionSchema, value => value.decision);
    return { fields: [constraint, decision], value: () => ({ constraint: constraint.value(), decision: decision.value() }) };
  });

  const recordedCheckSchema = recordSchema<RecordedCheck>("RecordedCheck", "RecordedCheck", read => {
    const variable = read("variable", () => numberSchema, value => value.variable);
    const contribution = read("contribution", () => contributionKeySchema, value => value.contribution);
    const bound = read("bound", () => variableBoundSchema, value => value.bound);
    const outcome = read("outcome", () => boundCheckOutcomeSchema, value => value.outcome);
    return { fields: [variable, contribution, bound, outcome], value: () => ({ variable: variable.value(), contribution: contribution.value(), bound: bound.value(), outcome: outcome.value() }) };
  });

  const variableBoundSchema: RecordSchema<VariableBound> = unionSchema<VariableBound>("VariableBound",
    () => [producerBoundSchema, demandBoundSchema], value => {
    switch (value.kind) {
      case "producer": return producerBoundSchema.stage(value);
      case "demand": return demandBoundSchema.stage(value);
    }
  });

  const producerBoundSchema = recordSchema<ProducerBoundRecord>("ProducerBound", "producer", read => {
    const contribution = read("contribution", () => contributionKeySchema, value => value.contribution);
    const variable = read("variable", () => numberSchema, value => value.variable);
    const value = read("value", () => typeEvidenceSchema, value => value.value);
    const error = read("error", () => nullableSchema(errorValueSchema), value => value.error);
    return { fields: [contribution, variable, value, error], value: () => ({ kind: "producer", contribution: contribution.value(), variable: variable.value(), value: value.value(), error: error.value() }) };
  });

  const demandBoundSchema = recordSchema<DemandBoundRecord>("DemandBound", "demand", read => {
    const contribution = read("contribution", () => contributionKeySchema, value => value.contribution);
    const variable = read("variable", () => numberSchema, value => value.variable);
    const value = read("value", () => typeEvidenceSchema, value => value.value);
    const error = read("error", () => nullableSchema(errorValueSchema), value => value.error);
    return { fields: [contribution, variable, value, error], value: () => ({ kind: "demand", contribution: contribution.value(), variable: variable.value(), value: value.value(), error: error.value() }) };
  });

  const boundCheckOutcomeSchema: RecordSchema<BoundCheckOutcome> = unionSchema<BoundCheckOutcome>("BoundCheckOutcome",
    () => [satisfiedCheckSchema, refusedCheckSchema, errorDecisionSchema], value => {
    switch (value.kind) {
      case "error": return errorDecisionSchema.stage(value);
      case "satisfied": return satisfiedCheckSchema.stage(value);
      case "refused": return refusedCheckSchema.stage(value);
    }
  });

  const satisfiedCheckSchema = recordSchema<SatisfiedCheckRecord>("SatisfiedCheck", "satisfied", read => {
    const embedding = read("embedding", () => embeddingDecisionSchema, value => value.embedding);
    return { fields: [embedding], value: () => ({ kind: "satisfied", embedding: embedding.value() }) };
  });

  const refusedCheckSchema = recordSchema<RefusedCheckRecord>("RefusedCheck", "refused", read => {
    const reason = read("reason", () => boundRefusalSchema, value => value.reason);
    return { fields: [reason], value: () => ({ kind: "refused", reason: reason.value() }) };
  });

  const boundRefusalSchema = enumSchema("BoundRefusal", ["signature-use-demand","conflicting-destinations","accumulator-widening","binder-constraint","literal-inexact"]);

  const bodyTypingSchema = recordSchema<BodyTyping>("BodyTyping", "BodyTyping", read => {
    const body = read("body", () => bodySchema, value => value.body);
    const captures = read("captures", () => arraySchema(captureRowSchema), value => value.captures);
    const signature = read("signature", () => sigSchema, value => value.signature);
    const completion = read("completion", () => tSchema, value => value.completion);
    const yielded = read("yielded", () => nullableSchema(tSchema), value => value.yielded);
    const sent = read("sent", () => nullableSchema(tSchema), value => value.sent);
    return { fields: [body, captures, signature, completion, yielded, sent], value: () => ({ body: body.value(), captures: captures.value(), signature: signature.value(), completion: completion.value(), yielded: yielded.value(), sent: sent.value() }) };
  });

  const iteratorCallSchema = recordSchema<IteratorCallDecision>("IteratorCallDecision", "IteratorCallDecision", read => {
    const endpoint = read("endpoint", () => hirCallableEndpointSchema, value => value.endpoint);
    const signature = read("signature", () => sigSchema, value => value.signature);
    const bindings = read("bindings", () => bindingVectorSchema, value => value.bindings);
    return { fields: [endpoint, signature, bindings], value: () => ({
      endpoint: endpoint.value(), signature: signature.value(), bindings: bindings.value(),
    }) };
  });
  const iteratorCloseSchema = recordSchema<NonNullable<IteratorDecision["close"]>>("IteratorCloseDecision", "IteratorCloseDecision", read => {
    const optional = read("optional", () => booleanSchema, value => value.optional);
    const call = read("call", () => iteratorCallSchema, value => value.call);
    return { fields: [optional, call], value: () => ({ optional: optional.value(), call: call.value() }) };
  });
  const resultRole = enumSchema("IteratorResultMember", ["done", "value"]);
  const iteratorRead = recordSchema<IteratorDecision["reads"][number]>("IteratorReadDecision", "IteratorReadDecision", read => {
    const arm = read("arm", () => numberSchema, value => value.arm);
    const member = read("member", () => resultRole, value => value.member);
    const getter = read("getter", () => nullableSchema(iteratorCallSchema), value => value.getter);
    return { fields: [arm, member, getter], value: () => ({
      arm: arm.value(), member: member.value(), getter: getter.value(),
    }) };
  });
  const iteratorSchema = recordSchema<IteratorDecision>("IteratorDecision", "IteratorDecision", read => {
    const receiver = read("receiver", () => tSchema, value => value.receiver);
    const acquire = read("acquire", () => iteratorCallSchema, value => value.acquire);
    const next = read("next", () => iteratorCallSchema, value => value.next);
    const reads = read("reads", () => arraySchema(iteratorRead), value => value.reads);
    const close = read("close", () => nullableSchema(iteratorCloseSchema), value => value.close);
    return { fields: [receiver, acquire, next, reads, close], value: () => ({
      receiver: receiver.value(), acquire: acquire.value(), next: next.value(), reads: reads.value(), close: close.value(),
    }) };
  });
  const iterationDecisionSchema = recordSchema<Extract<ConstraintDecision, { readonly kind: "iteration" }>>("IterationDecision", "iteration", read => {
    const iteration = read("iteration", () => iteratorSchema, value => value.iteration);
    return { fields: [iteration], value: () => ({ kind: "iteration", iteration: iteration.value() }) };
  });
  const selectionDecisionSchema = recordSchema<Extract<ConstraintDecision, { readonly kind: "selection" }>>("SelectionDecision", "selection", read => {
    const result = read("result", () => tSchema, value => value.result);
    return { fields: [result], value: () => ({ kind: "selection", result: result.value() }) };
  });
  const constraintDecisionSchema: RecordSchema<ConstraintDecision> = unionSchema<ConstraintDecision>("ConstraintDecision",
    () => [equalityDecisionSchema, flowDecisionSchema, literalDecisionSchema, memberConstraintDecisionSchema, indexConstraintDecisionSchema, callDecisionSchema, constructDecisionSchema, operatorConstraintDecisionSchema, selectionDecisionSchema, constructionDecisionSchema, protocolDecisionSchema, iterationDecisionSchema, refinementConstraintDecisionSchema, dischargeDecisionSchema, defaultDecisionSchema, closureConstraintDecisionSchema, deferredConstraintDecisionSchema, errorDecisionSchema], value => {
    switch (value.kind) {
      case "error": return errorDecisionSchema.stage(value);
      case "eq": return equalityDecisionSchema.stage(value);
      case "flow": return flowDecisionSchema.stage(value);
      case "literal": return literalDecisionSchema.stage(value);
      case "member": return memberConstraintDecisionSchema.stage(value);
      case "index": return indexConstraintDecisionSchema.stage(value);
      case "call": return callDecisionSchema.stage(value);
      case "construct": return constructDecisionSchema.stage(value);
      case "op": return operatorConstraintDecisionSchema.stage(value);
      case "selection": return selectionDecisionSchema.stage(value);
      case "construct-literal": return constructionDecisionSchema.stage(value);
      case "protocol": return protocolDecisionSchema.stage(value);
      case "iteration": return iterationDecisionSchema.stage(value);
      case "refine": return refinementConstraintDecisionSchema.stage(value);
      case "discharge": return dischargeDecisionSchema.stage(value);
      case "default": return defaultDecisionSchema.stage(value);
      case "closure": return closureConstraintDecisionSchema.stage(value);
      case "deferred": return deferredConstraintDecisionSchema.stage(value);
    }
  });

  const equalityDecisionSchema = recordSchema<EqualityDecisionRecord>("EqualityDecision", "eq", read => {
    const equivalent = read("equivalent", () => booleanSchema, value => value.equivalent);
    return { fields: [equivalent], value: () => ({ kind: "eq", equivalent: equivalent.value() }) };
  });

  const flowDecisionSchema = recordSchema<FlowDecisionRecord>("FlowDecision", "flow", read => {
    const embedding = read("embedding", () => embeddingDecisionSchema, value => value.embedding);
    return { fields: [embedding], value: () => ({ kind: "flow", embedding: embedding.value() }) };
  });

  const literalDecisionSchema = recordSchema<LiteralDecisionRecord>("LiteralDecision", "literal", read => {
    const embedding = read("embedding", () => embeddingDecisionSchema, value => value.embedding);
    return { fields: [embedding], value: () => ({ kind: "literal", embedding: embedding.value() }) };
  });

  const memberConstraintDecisionSchema = recordSchema<MemberConstraintDecisionRecord>("MemberConstraintDecision", "member", read => {
    const member = read("member", () => memberDecisionSchema, value => value.member);
    const refinement = read("refinement", () => nullableSchema(decisionValues.narrowedRefinementSchema), value => value.refinement);
    return { fields: [member, refinement], value: () => ({ kind: "member", member: member.value(), refinement: refinement.value() }) };
  });

  const indexCarrierSchema = enumSchema<IndexDecision["carrier"]>("IndexCarrier", ["array", "fixed-array"]);
  const destinationCheckSchema = enumSchema("DestinationCheck", ["before-value", "after-value"]);
  const indexDecisionSchema = recordSchema<IndexDecision>("IndexDecision", "IndexDecision", read => {
    const carrier = read("carrier", () => indexCarrierSchema, value => value.carrier);
    const holding = read("holding", () => decisionValues.receiverAccessSchema, value => value.holding);
    const receiver = read("receiver", () => tSchema, value => value.receiver);
    const key = read("key", () => tSchema, value => value.key);
    const get = read("read", () => nullableSchema(tSchema), value => value.read);
    const set = read("write", () => nullableSchema(tSchema), value => value.write);
    const failure = read("failure", () => decisionValues.checkFailureSchema, value => value.failure);
    const writeCheck = read("writeCheck", () => nullableSchema(destinationCheckSchema), value => value.writeCheck);
    return { fields: [carrier, holding, receiver, key, get, set, failure, writeCheck], value: () => ({ carrier: carrier.value(),
      holding: holding.value(), receiver: receiver.value(),
      key: key.value(), read: get.value(), write: set.value(), failure: failure.value(), writeCheck: writeCheck.value() }) };
  });
  const indexConstraintDecisionSchema = recordSchema<IndexConstraintDecisionRecord>("IndexConstraintDecision", "index", read => {
    const index = read("index", () => indexDecisionSchema, value => value.index);
    return { fields: [index], value: () => ({ kind: "index", index: index.value() }) };
  });

  const callDecisionSchema = recordSchema<CallDecisionRecord>("CallDecision", "call", read => {
    const application = read("application", () => applicationDecisionSchema, value => value.application);
    const operation = read("operation", () => nullableSchema(operationOutcomeSchema), value => value.operation);
    return { fields: [application, operation], value: () => ({ kind: "call", application: application.value(), operation: operation.value() }) };
  });

  const checkedConstructSchema = recordSchema<ClassConstructionDecision["selection"]>("CheckedConstructor", "CheckedConstructor", read => {
    const targetClass = read("targetClass", () => itemNodeRefSchema, value => value.targetClass);
    const instance = read("instance", () => tSchema, value => value.instance);
    const offer = read("offer", () => sigSchema, value => value.offer);
    const originalSignature = read("originalSignature", () => sigSchema, value => value.originalSignature);
    const originalOwner = read("originalOwner", () => itemNodeRefSchema, value => value.originalOwner);
    return { fields: [targetClass, instance, offer, originalSignature, originalOwner], value: () => ({
      targetClass: targetClass.value(), instance: instance.value(), offer: offer.value(),
      originalSignature: originalSignature.value(), originalOwner: originalOwner.value(),
    }) };
  });

  const appliedClassBaseSchema = recordSchema<AppliedClassBase>("AppliedClassBase", "base", read => {
    const instance = read("instance", () => tSchema, value => value.instance);
    const declaration = read("declaration", () => itemNodeRefSchema, value => value.declaration);
    const clause = read("clause", () => nSchema, value => value.clause);
    const operand = read("operand", () => nSchema, value => value.operand);
    const base = read("base", () => tSchema, value => value.base);
    return { fields: [instance, declaration, clause, operand, base], value: () => ({ kind: "base",
      instance: instance.value(), declaration: declaration.value(), clause: clause.value(), operand: operand.value(), base: base.value(),
    }) };
  });
  const inheritedStepSchema = recordSchema<InheritedConstructorStep>("InheritedConstructorStep", "InheritedConstructorStep", read => {
    const heritage = read("heritage", () => appliedClassBaseSchema, value => value.heritage);
    const bindings = read("bindings", () => bindingVectorSchema, value => value.bindings);
    return { fields: [heritage, bindings], value: () => ({ heritage: heritage.value(), bindings: bindings.value() }) };
  });
  const inheritedSchema = arraySchema(inheritedStepSchema);
  const implicitConstructorSchema = recordSchema<Extract<ConstructorInvocation, { kind: "implicit" }>>("ImplicitConstructor", "implicit", read => {
    const instance = read("instance", () => tSchema, value => value.instance);
    const receiver = read("receiver", () => tSchema, value => value.receiver);
    const owner = read("owner", () => itemNodeRefSchema, value => value.owner);
    const bindings = read("bindings", () => bindingVectorSchema, value => value.bindings);
    const inherited = read("inherited", () => inheritedSchema, value => value.inherited);
    return { fields: [instance, receiver, owner, bindings, inherited], value: () => ({ kind: "implicit", instance: instance.value(), receiver: receiver.value(),
      owner: owner.value(), bindings: bindings.value(), inherited: inherited.value() }) };
  });

  const declaredConstructorSchema = recordSchema<Extract<ConstructorInvocation, { kind: "declared" }>>("DeclaredConstructor", "declared", read => {
    const instance = read("instance", () => tSchema, value => value.instance);
    const receiver = read("receiver", () => tSchema, value => value.receiver);
    const owner = read("owner", () => itemNodeRefSchema, value => value.owner);
    const bindings = read("bindings", () => bindingVectorSchema, value => value.bindings);
    const inherited = read("inherited", () => inheritedSchema, value => value.inherited);
    const endpoint = read("endpoint", () => hirCallableEndpointSchema, value => value.endpoint);
    const ordinal = read("ordinal", () => numberSchema, value => value.ordinal);
    const signature = read("signature", () => sigSchema, value => value.signature);
    const parameters = read("parameters", () => arraySchema(parameterMappingSchema), value => value.parameters);
    return { fields: [instance, receiver, owner, bindings, inherited, endpoint, ordinal, signature, parameters], value: () => ({
      kind: "declared", instance: instance.value(), receiver: receiver.value(), owner: owner.value(), bindings: bindings.value(), inherited: inherited.value(), endpoint: endpoint.value(),
      ordinal: ordinal.value(), signature: signature.value(), parameters: parameters.value(),
    }) };
  });

  const constructorSchema = unionSchema<ConstructorInvocation>("ConstructorInvocation",
    () => [implicitConstructorSchema, declaredConstructorSchema], value => value.kind === "implicit"
      ? implicitConstructorSchema.stage(value) : declaredConstructorSchema.stage(value));
  const derivedFieldOrderSchema = enumSchema<ClassConstructionDecision["derivedFieldInitialization"]>("DerivedFieldInitialization",
    ["before-base", "after-base"]);
  const allocationSchema = recordSchema<Extract<ConstructionExecution, { kind: "allocation" }>>("ClassAllocation", "allocation", read => {
    const failure = read("failure", () => checkFailureSchema, value => value.failure);
    return { fields: [failure], value: () => ({ kind: "allocation", failure: failure.value() }) };
  });
  const baseInitializationSchema = recordSchema<Extract<ConstructionExecution, { kind: "base-initialization" }>>("BaseInitialization", "base-initialization", read => {
    const completion = read("completion", () => tSchema, value => value.completion);
    return { fields: [completion], value: () => ({ kind: "base-initialization", completion: completion.value() }) };
  });
  const executionSchema = unionSchema<ConstructionExecution>("ConstructionExecution",
    () => [allocationSchema, baseInitializationSchema], value => value.kind === "allocation"
      ? allocationSchema.stage(value) : baseInitializationSchema.stage(value));
  const classConstructionSchema = recordSchema<ClassConstructionDecision>("ClassConstruction", "ClassConstruction", read => {
    const selection = read("selection", () => checkedConstructSchema, value => value.selection);
    const appliedSignature = read("appliedSignature", () => sigSchema, value => value.appliedSignature);
    const target = read("target", () => constructorSchema, value => value.target);
    const execution = read("execution", () => executionSchema, value => value.execution);
    const derivedFieldInitialization = read("derivedFieldInitialization", () => derivedFieldOrderSchema, value => value.derivedFieldInitialization);
    return { fields: [selection, appliedSignature, target, execution, derivedFieldInitialization], value: () => ({
      selection: selection.value(), appliedSignature: appliedSignature.value(), target: target.value(), execution: execution.value(),
      derivedFieldInitialization: derivedFieldInitialization.value(),
    }) };
  });

  const constructDecisionSchema = recordSchema<ConstructDecisionRecord>("ConstructDecision", "construct", read => {
    const construction = read("construction", () => classConstructionSchema, value => value.construction);
    return { fields: [construction], value: () => ({ kind: "construct", construction: construction.value() }) };
  });

  const operatorConstraintDecisionSchema = recordSchema<OperatorConstraintDecisionRecord>("OperatorConstraintDecision", "op", read => {
    const operation = read("operation", () => operationDecisionSchema, value => value.operation);
    return { fields: [operation], value: () => ({ kind: "op", operation: operation.value() }) };
  });

  const constructionDecisionSchema = recordSchema<ConstructionDecisionRecord>("ConstructionDecision", "construct-literal", read => {
    const operation = read("operation", () => operationDecisionSchema, value => value.operation);
    return { fields: [operation], value: () => ({ kind: "construct-literal", operation: operation.value() }) };
  });

  const protocolDecisionSchema = recordSchema<ProtocolDecisionRecord>("ProtocolDecision", "protocol", read => {
    const operation = read("operation", () => operationDecisionSchema, value => value.operation);
    return { fields: [operation], value: () => ({ kind: "protocol", operation: operation.value() }) };
  });

  const refinementConstraintDecisionSchema = recordSchema<RefinementConstraintDecisionRecord>("RefinementConstraintDecision", "refine", read => {
    const refinement = read("refinement", () => refinementDecisionSchema, value => value.refinement);
    return { fields: [refinement], value: () => ({ kind: "refine", refinement: refinement.value() }) };
  });

  const dischargeDecisionSchema = recordSchema<DischargeDecisionRecord>("DischargeDecision", "discharge", read => {
    const proof = read("proof", () => dischargeProofSchema, value => value.proof);
    return { fields: [proof], value: () => ({ kind: "discharge", proof: proof.value() }) };
  });

  const defaultDecisionSchema = recordSchema<DefaultDecisionRecord>("DefaultDecision", "default", read => {
    const type = read("type", () => tSchema, value => value.type);
    return { fields: [type], value: () => ({ kind: "default", type: type.value() }) };
  });

  const closureConstraintDecisionSchema = recordSchema<ClosureConstraintDecisionRecord>("ClosureConstraintDecision", "closure", read => {
    const closure = read("closure", () => closureDecisionSchema, value => value.closure);
    return { fields: [closure], value: () => ({ kind: "closure", closure: closure.value() }) };
  });

  const deferredConstraintDecisionSchema = recordSchema<DeferredConstraintDecisionRecord>("DeferredConstraintDecision", "deferred", read => {
    const deferred = read("deferred", () => deferredDecisionSchema, value => value.deferred);
    return { fields: [deferred], value: () => ({ kind: "deferred", deferred: deferred.value() }) };
  });

  function stageRoot(input: TextRoot): Staged {
    switch (input.kind) {
      case "ConstraintSet": return constraintSetSchema.stage(input.value);
      case "AtomicContribution": return atomicContributionSchema.stage(input.value);
      case "InferenceGroup": return inferenceGroupSchema.stage(input.value);
      case "Solution": return solutionSchema.stage(input.value);
      case "MemberKey": return memberKeySchema.stage(input.value);
      case "MemberOrigin": return memberOriginSchema.stage(input.value);
      case "LiteralValue": return literalValueSchema.stage(input.value);
      case "InferenceVariable": return inferenceVariableSchema.stage(input.value);
      case "InferenceCandidateList": return hirCandidateListSchema.stage(input.value);
      case "TypeEvidence": return typeEvidenceSchema.stage(input.value);
      case "Constraint": return constraintSchema.stage(input.value);
      case "FinalVariable": return finalVariableSchema.stage(input.value);
      case "SolvedConstraint": return solvedConstraintSchema.stage(input.value);
      case "RecordedCheck": return recordedCheckSchema.stage(input.value);
      case "BodyTyping": return bodyTypingSchema.stage(input.value);
      case "TypeComponent": return typeComponentSchema.stage(input.value);
    }
  }
  return { closureConstraintDecisionSchema, solutionSchema, finalVariableSchema, solvedConstraintSchema, recordedCheckSchema, variableBoundSchema, producerBoundSchema, demandBoundSchema, boundCheckOutcomeSchema, satisfiedCheckSchema, refusedCheckSchema, boundRefusalSchema, bodyTypingSchema, constraintDecisionSchema, equalityDecisionSchema, flowDecisionSchema, literalDecisionSchema, memberConstraintDecisionSchema, indexConstraintDecisionSchema, callDecisionSchema, constructDecisionSchema, operatorConstraintDecisionSchema, constructionDecisionSchema, protocolDecisionSchema, refinementConstraintDecisionSchema, dischargeDecisionSchema, defaultDecisionSchema, deferredConstraintDecisionSchema, constraintSetSchema, inferenceGroupSchema, atomicContributionSchema, stageRoot };
}

export function createTextSchemas(): DecisionsSchemas {
  const data = createDataSchemas();
  const contributions = createContributionsSchemas(data);
  const evidence = createEvidenceSchemas(data);
  const errors = createErrorSchemas(data, evidence);
  const captureValues = createCaptureValuesSchemas(data, evidence, errors);
  const pointers = createPointersSchemas(captureValues, data, evidence);
  const captures = createCapturesSchemas(captureValues, data, pointers);
  const constraints = createConstraintsSchemas(captureValues, captures, contributions, data, errors);
  const decisionValues = createDecisionValuesSchemas(captureValues, constraints, data, evidence, () => operations.nativeArrayPlanSchema);
  const ruleInputs = createRuleInputsSchemas(captureValues, captures, constraints, data, evidence);
  const invocations = createInvocationsSchemas(data, ruleInputs, decisionValues);
  const operations = createOperationsSchemas(constraints, data, decisionValues, evidence, invocations);
  return createDecisionsSchemas(captureValues, constraints, contributions, data, decisionValues, evidence, invocations, operations, errors);
}

