import type { UnitRequest, UnitResult } from "../diag/contract.js";
import { throwInvariant } from "../diag/index.js";
import type { Origin, TyId } from "../ids/contract.js";
import type { CapturedFact, ClassDeclaration, ClassExpression, CheckedPhase, ExpressionWithTypeArguments, HeritageClause } from "../ir-hir/contract.js";
import { checkedClassBaseSourceOf, checkedInterfaceHeritageSourcesOf } from "../ir-hir/index.js";
import { admitTypePublicationStep, projectBindingValues, readType, refuseTypeConstruction, sameNominalInstanceOwner, substitute, verifyBindings, viewTypes, visitNominalInstanceDeclarations } from "../ir-types/index.js";
import type { TypePublicationStop } from "../ir-types/contract.js";
import type { ClassHeritage, ClassHeritageRequest, ClassInterface } from "../ir-infer/contract.js";
import type { ClassInterfaceOf, HeritageOf, HeritageOfDeps } from "./contract.js";
import { finishTypeTransform } from "./signatures.js";

type CheckedClass = ClassDeclaration<CheckedPhase> | ClassExpression<CheckedPhase>;
type Admit = (work?: number, records?: number) => TypePublicationStop | null;
interface UnavailableInterface {
  readonly fact: Extract<CapturedFact<TyId>, { readonly kind: "unavailable" }>;
  readonly clause: HeritageClause<CheckedPhase>;
  readonly operand: ExpressionWithTypeArguments<CheckedPhase>;
}

function ready<Value>(value: Value): UnitResult<Value> {
  return { kind: "ok", value, diagnostics: [], positions: [{ position: { kind: "result" }, error: null }], emissions: [] };
}

function withAppliedClass<Value>(deps: HeritageOfDeps, request: ClassHeritageRequest, unit: UnitRequest, origin: Origin,
  complete: (owner: CheckedClass, admit: Admit, stopped: (failure: TypePublicationStop) => UnitResult<Value>,
    invalid: (message: string) => never) => UnitResult<Value>,
): { readonly kind: "done"; readonly value: UnitResult<Value> } {
  const done = (value: UnitResult<Value>): { readonly kind: "done"; readonly value: UnitResult<Value> } =>
    ({ kind: "done", value });
  const stopped = (failure: TypePublicationStop) => refuseTypeConstruction(deps.typeWork, failure, origin, unit);
  const admit = (work = 1, records = 0) => admitTypePublicationStep(deps.typeWork, work, records);
  const invalid = (message: string): never => throwInvariant({ owner: "decls", query: null, origin, message });
  const start = admit();
  if (start !== null) return done(stopped(start));
  const { declaration: definition, instance } = request;
  const qualified = admit(1 + definition.length);
  if (qualified !== null) return done(stopped(qualified));
  const cut = deps.cuts.declaration(definition);
  if (cut !== null) return done({ kind: "refused", diagnostics: cut.diagnostics });
  const owner = deps.itemOf(definition);
  const type = readType(deps.types, instance);
  if (owner?.kind !== "ClassDeclaration" && owner?.kind !== "ClassExpression" || owner.tsonic.definition !== definition
    || type.kind !== "declared" || type.facet !== "instance" || type.extent !== null || type.definition !== definition)
    return invalid("Class heritage requires its actual checked class and nominal instance.");
  const setup = admit(1, 2);
  if (setup !== null) return done(stopped(setup));
  const bindings = request.bindings;
  const scope = deps.scopeOf(definition);
  const verified = verifyBindings([{ vector: bindings, scope }], viewTypes(deps.types).terms.length, admit);
  if (verified.kind === "resource-stop") return done(stopped(verified.stop));
  const self = bindings.selfBindings.at(-1);
  if (verified.violations.length !== 0 || scope.methodParameters.length !== 0
    || type.arguments.length !== owner.tsonic.parameters.length || bindings.classBindings.length !== type.arguments.length
    || self?.kind !== "bound" || self.owner !== definition || self.type !== instance)
    return invalid("Class heritage requires its actual complete instance environment.");
  for (let position = 0; position < type.arguments.length; position += 1) {
    const paid = admit();
    if (paid !== null) return done(stopped(paid));
    const binder = bindings.classBindings[position];
    const parameter = owner.tsonic.parameters[position];
    if (binder?.kind !== "bound" || parameter === undefined || binder.parameter !== parameter.declaration
      || binder.type !== type.arguments[position])
      return invalid("A heritage argument must bind that exact checked class parameter.");
  }
  return done(complete(owner, admit, stopped, invalid));
}

export const heritageOf: HeritageOf = (deps, request, unit, origin) => withAppliedClass<ClassHeritage>(deps, request, unit, origin, (owner, admit, stopped, invalid) => {
  const { declaration: definition, instance, bindings } = request;
  const complete = (clause: HeritageClause<CheckedPhase> | null, operand: ExpressionWithTypeArguments<CheckedPhase> | null) => {
    const retain = admit(1, 4);
    if (retain !== null) return stopped(retain);
    const declaration = { owner: definition, node: owner.id };
    if (clause === null || operand === null) return ready<ClassHeritage>({ kind: "root", instance, declaration });
    const phase = operand.tsonic;
    if (phase.role !== "heritage") return invalid("A class base requires its actual checked heritage role.");
    const fact = phase.type;
    const at = { clause: clause.id, operand: operand.id };
    if (fact.kind === "unavailable") return ready<ClassHeritage>({ kind: "unavailable", instance, declaration, ...at, fact });
    const source = readType(deps.types, fact.value);
    if (source.kind !== "declared" || source.facet !== "instance" || source.extent !== null || source.definition === definition)
      return invalid("An available class base must be its actual checked nominal instance.");
    const applied = finishTypeTransform(deps,
      substitute(deps.types, [fact.value], bindings, deps.typeExpansion, deps.typeWork), operand.origin, unit);
    if (applied.kind === "refused") return applied;
    const base = applied.value[0];
    if (base === undefined) return invalid("Heritage substitution did not return its actual base.");
    return ready<ClassHeritage>({ kind: "base", instance, declaration, ...at, base });
  };
  return checkedClassBaseSourceOf(owner, {
    admit: () => {
      const stop = admit();
      return stop === null ? null : stopped(stop);
    },
    check: operand => {
      const denied = deps.cuts.syntax(operand);
      return denied === null ? null : { kind: "refused", diagnostics: denied.diagnostics };
    },
    invalid: role => invalid(role === "clause" ? "A heritage clause must belong to its actual checked class."
      : role === "base" ? "A class base must name exactly its authored extends operand."
        : "A class base must retain its actual checked extends operand."),
    root: () => complete(null, null),
    base: complete,
  });
});

export const classInterfaceOf: ClassInterfaceOf = (deps, request, unit, origin) =>
  withAppliedClass<ClassInterface>(deps, request, unit, origin, (owner, admit, stopped, invalid) => {
    const { declaration: definition, instance, bindings, destination } = request;
    const start = admit();
    if (start !== null) return stopped(start);
    const target = readType(deps.types, destination);
    const targetType = visitNominalInstanceDeclarations<UnitResult<ClassInterface>>(target, count => {
      const paid = admit(count);
      return paid === null ? null : stopped(paid);
    }, definition => {
      const denied = deps.cuts.declaration(definition);
      if (denied !== null) return { kind: "refused", diagnostics: denied.diagnostics };
      const fragment = deps.itemOf(definition);
      if (fragment?.kind !== "InterfaceDeclaration") return false;
      const actual = fragment.tsonic.definition;
      const paid = admit(actual.length);
      return paid !== null ? stopped(paid) : actual === definition;
    });
    if (typeof targetType !== "boolean") return targetType;
    if (!targetType) return invalid("An applied interface destination must retain all of its actual Checked declarations.");
    const setup = admit(1, 1);
    if (setup !== null) return stopped(setup);
    const retained: { unavailable: UnavailableInterface | null } = { unavailable: null };
    const matched = checkedInterfaceHeritageSourcesOf<UnitResult<ClassInterface>>(owner, {
      admit: () => {
        const cut = admit();
        return cut === null ? null : stopped(cut);
      },
      invalid: () => invalid("An implemented interface requires its actual checked clause and operand."),
      visit: (clause, operand) => {
        const refused = deps.cuts.syntax(operand);
        if (refused !== null) return { kind: "refused", diagnostics: refused.diagnostics };
        const read = admit();
        if (read !== null) return stopped(read);
        const phase = operand.tsonic;
        if (phase.role !== "heritage") return invalid("An implemented interface requires its actual checked heritage role.");
        const fact = phase.type;
        if (fact.kind === "unavailable") {
          if (retained.unavailable === null) {
            const reserve = admit(1, 1);
            if (reserve !== null) return stopped(reserve);
            retained.unavailable = { fact, clause, operand };
          }
          return null;
        }
        const raw = sameNominalInstanceOwner(readType(deps.types, fact.value), target, admit);
        if (typeof raw !== "boolean") return stopped(raw);
        if (!raw) return null;
        const prepare = admit(4, 4);
        if (prepare !== null) return stopped(prepare);
        const applied = finishTypeTransform(deps, projectBindingValues(deps.types,
          { types: [fact.value], signatures: [], bindings: [] }, bindings, deps.typeExpansion,
          { work: count => admit(count), retain: count => admit(0, count) }), operand.origin, unit);
        if (applied.kind === "refused") return applied;
        if (applied.value.types[0] !== destination) return null;
        const reserve = admit(1, 4);
        if (reserve !== null) return stopped(reserve);
        return ready({ kind: "interface", instance, declaration: { owner: definition, node: owner.id },
          clause: clause.id, operand: operand.id, destination });
      },
    });
    if (matched !== null) return matched;
    const reserve = admit(1, 4);
    if (reserve !== null) return stopped(reserve);
    const declaration = { owner: definition, node: owner.id };
    const unavailable = retained.unavailable;
    return unavailable !== null
      ? ready({ kind: "unavailable", instance, declaration, clause: unavailable.clause.id,
        operand: unavailable.operand.id, fact: unavailable.fact })
      : ready({ kind: "not-declared", instance, declaration });
  });
