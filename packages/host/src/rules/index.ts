import type { Result } from "../diag/contract.js";
import { hostDiagnosticCode } from "../diag/index.js";
import type { Constraint, ConstraintScheme, RefinementDecision, RuleContext, RuleOutcome, ThrowOperandUseInput, VariableRule } from "../ir-infer/contract.js";
import { readType, refuseTypeConstruction } from "../ir-types/index.js";
import type { CreateRuleTable, RulesDeps, TypePatternMatch } from "./contract.js";
import { settleEmbedding } from "./embed.js";
import { callerDefect, notDecidedYet } from "./frontier.js";
import { decideOperator, refuseOperator } from "./operators.js";
import { decideIndex, decideIndexedIteration, decidePropertyKeyIteration, decideProtocol, decideStringIteration, flowScheme, indexScheme, protocolScheme, memberRules, narrowOptionalRead, operatorScheme } from "./schemes.js";
import { localVariableRule, signatureVariableRule } from "./variables.js";
import { defaultScheme, literalVariableRule, storageEqualityScheme } from "./literal-default.js";
import { decideLiteralFit, literalScheme } from "./literal-fit.js";
import { callScheme, constructScheme, decideCandidate, replayAuthoredCandidate } from "./candidates.js";
import { decideCaptureModes } from "./captures.js";
import { closureScheme } from "./closure-contribution.js";
import { decideClosure } from "./closure.js";
import { constructLiteral, constructionScheme } from "./construction.js";
import { correspondImplementation } from "./dispatch.js";
import { matchTypePattern as matchPattern } from "./type-pattern.js";

export { decideCaptureModes };
export const matchTypePattern: TypePatternMatch = matchPattern;

const decided = <Decision>(decision: Decision): Result<RuleOutcome<Decision>> =>
  ({ kind: "ok", value: { kind: "decided", decision }, diagnostics: [] });

const atContext = (rule: string) => (input: { readonly context: RuleContext }): never =>
  notDecidedYet(`the ${rule} rule`, input.context.origin);

const atConstraint = <Kind extends Constraint>(name: string): ConstraintScheme<Kind> => ({
  enumerate: input => notDecidedYet(`the enumeration of the ${name} constraint at node ${input.constraint.occurrence.node} of ${input.constraint.occurrence.body}`, null),
  evaluate: input => notDecidedYet(`the evaluation of the ${name} constraint at node ${input.constraint.occurrence.node} of ${input.constraint.occurrence.body}`, null),
});

const atVariable = (kind: string): VariableRule => ({
  finalize: input => notDecidedYet(`the finalisation of the ${kind} variable ${input.variable.id}`, null),
  check: input => notDecidedYet(`the bound check of the ${kind} variable ${input.variable.id}`, null),
});

function checkThrowOperandUse(deps: RulesDeps, { instance, statement, operand, origin, selected }: ThrowOperandUseInput): Result<null> {
  if (statement.body !== instance.body || operand.body !== instance.body || selected.producer.body !== instance.body)
    return callerDefect("a throw use requires its actual operand and producer in the same body instance", origin);
  const type = readType(deps.types, selected.kind === "application" ? selected.decision.result : selected.type);
  if (type.kind !== "intrinsic" || type.intrinsic !== "void") return { kind: "ok", value: null, diagnostics: [] };
  const code = hostDiagnosticCode("TSONIC_EFFECT_ONLY_THROW_OPERAND");
  return { kind: "refused", diagnostics: [{
    code: { kind: "host", name: code, rendered: code }, severity: "error", site: { kind: "source", origin },
    source: "rules", evidence: [], message: "An effect-only expression does not supply a value to throw.",
    arguments: [], related: [], fix: null,
  }] };
}

export const createRuleTable: CreateRuleTable = deps => {
  const { member, iteratorMember, resumeMember, scheme } = memberRules(deps);
  return {
    decideCaptureModes: input => decideCaptureModes(deps, input),
    checkThrowOperandUse: input => checkThrowOperandUse(deps, input),
    embed: (input, work) => settleEmbedding(deps, input, work),
    domainFit: atContext("domain-fit"),
    memoryEquivalent: atContext("memory-equivalent"),
    member,
    iteratorMember,
    resumeMember,
    index: (input, work) => {
      const index = decideIndex(deps, input, work);
      return "carrier" in index ? decided(index) : index;
    },
    indexedIteration: (input, work) => decideIndexedIteration(deps, input, work),
    propertyKeyIteration: (input, work) => decidePropertyKeyIteration(deps, input, work),
    stringIteration: (input, work) => decideStringIteration(deps, input, work),
    constructLiteral: (input, work) => constructLiteral(deps, input, work),
    correspondImplementation: (input, work) => correspondImplementation(deps, input, work),
    candidate: (input, source, work) => decideCandidate(deps, input, source, work),
    authoredCandidate: (input, source, work) => replayAuthoredCandidate(deps, input, source, work),
    operator: (input, work) => {
      const selected = decideOperator(deps, input.operator, input.operands, input.context.occurrence, input.context.origin, null, work);
      if (selected.kind === "operator-refusal") return refuseOperator(selected.reason, () => input.context.origin, work);
      return selected.kind === "selected" ? decided(selected) : refuseTypeConstruction(work.typeWork, selected, input.context.origin, work.unit);
    },
    literalFit: (input, work) => {
      const selected = decideLiteralFit(deps, input.literal, input.destination.type, input.context.origin, work);
      return selected.kind === "refused" ? selected : decided(selected.value);
    },
    protocol: (input, work) => decideProtocol(deps, input, work),
    refinement: (input, view, work) => {
      if (view !== null && "predicate" in view) {
        const { source, checked, context: { occurrence, origin } } = input;
        const qualifies = (component: typeof source.component) => component.kind === "body"
          && component.value.body === occurrence.body && component.value.node === occurrence.node;
        const storage = readType(deps.types, source.type);
        const instance = readType(deps.types, checked.type);
        if (view.occurrence.body !== occurrence.body || view.occurrence.node !== occurrence.node
          || view.predicate.body !== occurrence.body || view.local.body !== occurrence.body
          || !qualifies(source.component) || !qualifies(checked.component) || view.storage !== source.type || view.result !== checked.type
          || storage.kind !== "intrinsic" || storage.intrinsic !== "unknown"
          || instance.kind !== "declared" || instance.facet !== "instance" || instance.definition !== view.target.owner
          || instance.extent !== null || instance.arguments.length !== 0)
          return callerDefect("a caught class refinement requires its independently qualified source and matching class", origin);
        return decided<RefinementDecision>({ kind: "class-narrowed", source: source.type, result: checked.type,
          predicate: view.predicate, target: view.target, failure: deps.selectedNativeFacts.typeTestFailure });
      }
      if (input.source.type === input.checked.type) return decided({ kind: "identity", type: input.source.type });
      const refinement = narrowOptionalRead(deps, input.source.type, input.checked.type, view, work);
      if (refinement?.kind === "resource-limit") return refuseTypeConstruction(work.typeWork, refinement, input.context.origin, work.unit);
      return refinement === null ? notDecidedYet("the refinement rule", input.context.origin) : decided(refinement);
    },
    library: atContext("library"),
    core: atContext("core"),
    closure: (input, referenceHolding, work) => decideClosure(deps, input, referenceHolding, work),
    variables: { signature: signatureVariableRule(deps), local: localVariableRule(deps), binder: atVariable("binder"), literal: literalVariableRule(deps) },
    constraints: {
      eq: storageEqualityScheme(deps),
      flow: flowScheme(deps),
      literal: literalScheme(deps),
      op: operatorScheme(deps),
      member: scheme,
      index: indexScheme(deps),
      call: callScheme(deps),
      construct: constructScheme(deps),
      constructLiteral: constructionScheme(deps),
      closure: closureScheme(deps),
      protocol: protocolScheme(deps),
      refine: atConstraint("refinement"),
      default: defaultScheme,
    },
  };
};
