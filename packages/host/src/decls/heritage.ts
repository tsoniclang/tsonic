import type { UnitResult } from "../diag/contract.js";
import { throwInvariant } from "../diag/index.js";
import type { CheckedPhase, ExpressionWithTypeArguments, HeritageClause } from "../ir-hir/contract.js";
import { checkedClassBaseSourceOf } from "../ir-hir/index.js";
import { admitTypePublicationStep, readType, refuseTypeConstruction, substitute, verifyBindings, viewTypes } from "../ir-types/index.js";
import type { TypePublicationStop } from "../ir-types/contract.js";
import type { ClassHeritage } from "../ir-infer/contract.js";
import type { HeritageOf } from "./contract.js";
import { finishTypeTransform } from "./signatures.js";

export const heritageOf: HeritageOf = (deps, request, unit, origin) => {
  const done = (value: UnitResult<ClassHeritage>): { readonly kind: "done"; readonly value: UnitResult<ClassHeritage> } =>
    ({ kind: "done", value });
  const stopped = (failure: TypePublicationStop) => done(refuseTypeConstruction(deps.typeWork, failure, origin, unit));
  const admit = (work = 1, records = 0) => admitTypePublicationStep(deps.typeWork, work, records);
  const invalid = (message: string): never => throwInvariant({ owner: "decls", query: null, origin, message });
  const start = admit();
  if (start !== null) return stopped(start);
  const { declaration: definition, instance } = request;
  const qualified = admit(1 + definition.length);
  if (qualified !== null) return stopped(qualified);
  const cut = deps.cuts.declaration(definition);
  if (cut !== null) return done({ kind: "refused", diagnostics: cut.diagnostics });
  const owner = deps.itemOf(definition);
  const type = readType(deps.types, instance);
  if (owner?.kind !== "ClassDeclaration" && owner?.kind !== "ClassExpression" || owner.tsonic.definition !== definition
    || type.kind !== "declared" || type.facet !== "instance" || type.extent !== null || type.definition !== definition)
    return invalid("Class heritage requires its actual checked class and nominal instance.");
  const setup = admit(1, 2);
  if (setup !== null) return stopped(setup);
  const bindings = request.bindings;
  const scope = deps.scopeOf(definition);
  const verified = verifyBindings([{ vector: bindings, scope }], viewTypes(deps.types).terms.length, admit);
  if (verified.kind === "resource-stop") return stopped(verified.stop);
  const self = bindings.selfBindings.at(-1);
  if (verified.violations.length !== 0 || scope.methodParameters.length !== 0
    || type.arguments.length !== owner.tsonic.parameters.length || bindings.classBindings.length !== type.arguments.length
    || self?.kind !== "bound" || self.owner !== definition || self.type !== instance)
    return invalid("Class heritage requires its actual complete instance environment.");
  for (let position = 0; position < type.arguments.length; position += 1) {
    const paid = admit();
    if (paid !== null) return stopped(paid);
    const binder = bindings.classBindings[position];
    const parameter = owner.tsonic.parameters[position];
    if (binder?.kind !== "bound" || parameter === undefined || binder.parameter !== parameter.declaration
      || binder.type !== type.arguments[position])
      return invalid("A heritage argument must bind that exact checked class parameter.");
  }
  const complete = (clause: HeritageClause<CheckedPhase> | null, operand: ExpressionWithTypeArguments<CheckedPhase> | null) => {
    const retain = admit(1, 4);
    if (retain !== null) return stopped(retain);
    const declaration = { owner: definition, node: owner.id };
    const ready = (value: ClassHeritage) => done({ kind: "ok", value, diagnostics: [],
      positions: [{ position: { kind: "result" }, error: null }], emissions: [] });
    if (clause === null || operand === null) return ready({ kind: "root", instance, declaration });
    const phase = operand.tsonic;
    if (phase.role !== "heritage") return invalid("A class base requires its actual checked heritage role.");
    const fact = phase.type;
    const at = { clause: clause.id, operand: operand.id };
    if (fact.kind === "unavailable") return ready({ kind: "unavailable", instance, declaration, ...at, fact });
    const source = readType(deps.types, fact.value);
    if (source.kind !== "declared" || source.facet !== "instance" || source.extent !== null || source.definition === definition)
      return invalid("An available class base must be its actual checked nominal instance.");
    const applied = finishTypeTransform(deps,
      substitute(deps.types, [fact.value], bindings, deps.typeExpansion, deps.typeWork), operand.origin, unit);
    if (applied.kind === "refused") return done(applied);
    const base = applied.value[0];
    if (base === undefined) return invalid("Heritage substitution did not return its actual base.");
    return ready({ kind: "base", instance, declaration, ...at, base });
  };
  return checkedClassBaseSourceOf(owner, {
    admit: () => {
      const stop = admit();
      return stop === null ? null : stopped(stop);
    },
    check: operand => {
      const denied = deps.cuts.syntax(operand);
      return denied === null ? null : done({ kind: "refused", diagnostics: denied.diagnostics });
    },
    invalid: role => invalid(role === "clause" ? "A heritage clause must belong to its actual checked class."
      : role === "base" ? "A class base must name exactly its authored extends operand."
        : "A class base must retain its actual checked extends operand."),
    root: () => complete(null, null),
    base: complete,
  });
};
