import type { DataflowStop } from "../dataflow/contract.js";
import { chargeResultEntries, chargeWork, stronglyConnectedComponents } from "../dataflow/index.js";
import type { Violation } from "../diag/contract.js";
import { encodeKey } from "../ids/index.js";
import type { ReachedClass } from "../ir-types/contract.js";
import { sameNativeSignatureAbi, verifyBindings } from "../ir-types/index.js";
import type { DependencyComponent, DependencyRule, FactsSite, SummaryKey, VerifyDependencyInventory } from "./contract.js";
import { acceptsProvided } from "./execution-entry.js";
import { admitSummaryIdentity, dependencyReasonData, summaryBindings, summaryDefinition, summaryKey } from "./summary-key.js";
import { recordFinding, selectedMirBody } from "./verification.js";
import { validIndex } from "./verify-relations.js";

interface OperationCheck {
  readonly position: number;
  readonly successors: number[];
}

interface ComponentCheck {
  readonly position: number;
  readonly component: DependencyComponent;
  readonly rows: number[];
  readonly expected: Set<number>;
}

export const verifyDependencyInventory: VerifyDependencyInventory = (inventory, context, account) => {
  const initial = chargeWork(account, 1) ?? chargeResultEntries(account, 8);
  if (initial !== null) return initial;
  const violations: Violation<DependencyRule, FactsSite>[] = [];
  const positions = new Map<string, OperationCheck>();
  const successors: number[][] = [];
  const sources: (number | undefined)[] = [];
  let unreached: Map<number, SummaryKey> | null = null;
  const report = (rule: DependencyRule, site: FactsSite, detail: string): DataflowStop | null =>
    recordFinding(account, violations, "last", rule, site, detail);
  const verifyClass = (reached: ReachedClass, site: FactsSite): DataflowStop | null => {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const actual = reached.type;
    const type = validIndex(actual, context.types.terms.length) ? context.types.terms[actual] : undefined;
    if (type?.kind !== "declared" || type.facet !== "instance" || type.extent !== null)
      return report("execution-resolves", site, "A contextual execution requires its actual nominal reached class.");
    const qualified = chargeWork(account, 1 + type.definition.length) ?? chargeResultEntries(account, 2);
    if (qualified !== null) return qualified;
    const scope = context.bindingScopeOf(type.definition);
    if (scope !== null) {
      const bindings = reached.bindings;
      const verified = verifyBindings([{ vector: bindings, scope }], context.types.terms.length,
        (work, entries) => chargeWork(account, work) ?? chargeResultEntries(account, entries));
      if (verified.kind === "resource-stop") return verified.stop;
      const self = bindings.selfBindings.at(-1);
      let complete = verified.violations.length === 0 && scope.methodParameters.length === 0
        && self?.kind === "bound" && self.owner === type.definition && self.type === actual
        && bindings.classBindings.length === type.arguments.length;
      for (let ordinal = 0; complete && ordinal < type.arguments.length; ordinal += 1) {
        const row = chargeWork(account, 2);
        if (row !== null) return row;
        const binding = bindings.classBindings[ordinal];
        complete = binding?.kind === "bound" && binding.type === type.arguments[ordinal];
      }
      if (complete) return null;
    }
    return report("bindings-complete", site, "A contextual execution retains the actual reached class binding scope and arguments.");
  };
  for (let position = 0; position < inventory.operations.length; position += 1) {
    const row = chargeWork(account, 1) ?? chargeResultEntries(account, 3);
    if (row !== null) return row;
    const operation = inventory.operations[position];
    if (operation === undefined) throw new TypeError("A ready dependency inventory has a dense operation vector");
    const site: FactsSite = { kind: "summary", summary: operation };
    const identity = admitSummaryIdentity(operation, account);
    if (identity !== null) return identity;
    const key = summaryKey(operation);
    const outgoing: number[] = [];
    if (positions.has(key)) {
      const stop = report("operation-unique", site, "Every complete required operation occurs exactly once.");
      if (stop !== null) return stop;
    } else positions.set(key, { position, successors: outgoing });
    successors.push(outgoing);
    const lookup = chargeWork(account, 1);
    if (lookup !== null) return lookup;
    const definition = summaryDefinition(operation, context);
    if (definition === null || !context.definitionExists(definition)) {
      const stop = report("execution-resolves", site, "The complete operation resolves to an actual selected declaration and entry.");
      if (stop !== null) return stop;
    }
    if (operation.kind === "body") {
      const environment = operation.execution.environment;
      if (environment !== undefined) {
        const contextRead = chargeWork(account, 1) ?? chargeResultEntries(account, unreached === null ? 2 : 1);
        if (contextRead !== null) return contextRead;
        const receiver = environment.receiver;
        const formals = environment.formals;
        if (receiver !== null) {
          const stop = verifyClass(receiver, site);
          if (stop !== null) return stop;
        } else if (formals.length === 0) {
          const stop = report("execution-resolves", site, "A contextual execution has a reached receiver or an actual supplied formal.");
          if (stop !== null) return stop;
        }
        if (formals.length !== 0) {
          const input = chargeWork(account, 2);
          if (input !== null) return input;
          const signature = context.types.signatures[context.tirBody(operation.execution.instance).signature];
          let previous = -1;
          for (let ordinal = 0; ordinal < formals.length; ordinal += 1) {
            const read = chargeWork(account, 2);
            if (read !== null) return read;
            const row = formals[ordinal];
            if (row === undefined) throw new TypeError("A contextual execution has dense formal inputs.");
            const formal = row.formal;
            const selected = signature?.parameters[formal];
            if (!validIndex(formal, operation.execution.provided) || formal <= previous || selected?.passing !== "by-value" || selected.kind === "rest") {
              const stop = report("execution-resolves", site, "A reached formal input belongs to one supplied by-value slot in formal order.");
              if (stop !== null) return stop;
            }
            previous = formal;
            if (row.kind === "code") {
              const paid = chargeWork(account, 4);
              if (paid !== null) return paid;
              const term = selected === undefined ? undefined : context.types.terms[selected.type];
              const offered = term?.kind === "callable" && term.calls.length === 1 && term.constructs.length === 0 ? term.calls[0] : undefined;
              const code = row.reached;
              const compatible = offered === undefined ? false : sameNativeSignatureAbi(context.types.signatures[code.signature],
                context.types.signatures[offered], amount => chargeWork(account, amount));
              if (typeof compatible !== "boolean") return compatible;
              const bindings = code.instance.bindings;
              if (!compatible || bindings.kind !== "instantiated" || bindings.bindings.classBindings.length !== 0
                || bindings.bindings.methodBindings.length !== 0 || bindings.bindings.capturedBindings.length !== 0
                || bindings.bindings.selfBindings.length !== 0 || context.nativeFacts.captureFreeCallableCreation !== "native-value") {
                const stop = report("execution-resolves", site, "A reached code formal retains the actual capture-free native callable ABI.");
                if (stop !== null) return stop;
              }
              continue;
            }
            const stop = verifyClass(row.reached, site);
            if (stop !== null) return stop;
          }
        }
        (unreached ??= new Map()).set(position, operation);
      }
      const selected = selectedMirBody(operation.execution, context, account);
      if (selected.kind !== "complete") return selected;
      if (selected.value === null) {
        const stop = report("execution-resolves", site, "The complete operation resolves to an actual selected declaration and entry.");
        if (stop !== null) return stop;
      }
    } else {
      const lookup = chargeWork(account, 1);
      if (lookup !== null) return lookup;
      const selected = context.signatureIdOf(operation.execution.request);
      const signature = selected !== null && validIndex(selected, context.types.signatures.length) ? context.types.signatures[selected] : undefined;
      let valid = signature !== undefined && Object.is(signature.id, selected)
        && (signature.declaration === null || signature.declaration === definition);
      if (signature !== undefined) {
        const entry = acceptsProvided(signature, operation.execution.provided, account);
        if (entry.kind !== "complete") return entry;
        valid = valid && entry.value === true;
      }
      if (!valid) {
        const stop = report("execution-resolves", site, "The complete operation resolves to an actual selected declaration and entry.");
        if (stop !== null) return stop;
      }
    }
    const bindings = summaryBindings(operation);
    if (bindings.kind === "instantiated" && definition !== null) {
      const lookup = chargeWork(account, 1);
      if (lookup !== null) return lookup;
      const scope = context.bindingScopeOf(definition);
      let valid = scope !== null;
      if (scope !== null) {
        const checked = verifyBindings([{ vector: bindings.bindings, scope }], context.types.terms.length,
          (work, entries) => chargeWork(account, work) ?? chargeResultEntries(account, entries));
        if (checked.kind === "resource-stop") return checked.stop;
        valid = checked.violations.length === 0;
      }
      if (!valid) {
        const stop = report("bindings-complete", site, "An instantiated operation retains the complete qualified declaration binding scope.");
        if (stop !== null) return stop;
      }
    }
  }
  const edges = new Set<string>();
  let exactDispatches = 0;
  let exactEntryPlacements = 0;
  for (let position = 0; position < inventory.dependencies.length; position += 1) {
    const row = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (row !== null) return row;
    const dependency = inventory.dependencies[position];
    if (dependency === undefined) throw new TypeError("A ready dependency inventory has a dense dependency vector");
    const site: FactsSite = { kind: "node", at: { kind: "body", value: dependency.at } };
    const dependent: SummaryKey = { kind: "body", execution: dependency.dependent };
    const identities = admitSummaryIdentity(dependent, account) ?? admitSummaryIdentity(dependency.target, account)
      ?? chargeWork(account, dependency.at.body.length + 1);
    if (identities !== null) return identities;
    const source = positions.get(summaryKey(dependent)), target = positions.get(summaryKey(dependency.target));
    sources.push(source?.position);
    if (source === undefined || target === undefined) {
      const stop = report("dependency-resolves", site, "Both ends of every dependency occur in the same complete required-operation inventory.");
      if (stop !== null) return stop;
    } else {
      const entry = chargeResultEntries(account, 1);
      if (entry !== null) return entry;
      source.successors.push(target.position);
    }
    if (dependency.at.body !== dependency.dependent.instance.body) {
      const stop = report("cross-owner-qualified", site, "A typed dependency occurrence belongs to its complete dependent execution.");
      if (stop !== null) return stop;
    }
    if (!context.nodeExists(site.at)) {
      const stop = report("call-site-resolves", site, "A dependency retains an actual selected typed source occurrence.");
      if (stop !== null) return stop;
    }
    const reason = dependency.reason;
    if (typeof reason !== "string") {
      const paid = chargeWork(account, 2);
      if (paid !== null) return paid;
      if (!Number.isSafeInteger(reason.arm) || reason.arm < 0 || Object.is(reason.arm, -0) || reason.member !== "done" && reason.member !== "value") {
        const stop = report("dependency-resolves", site, "An iterator result read belongs to a nonnegative arm and its selected member.");
        if (stop !== null) return stop;
        continue;
      }
    }
    const identity = encodeKey([summaryKey(dependent), dependency.at.body, dependency.at.node, dependencyReasonData(reason), summaryKey(dependency.target)]);
    if (edges.has(identity)) {
      const stop = report("dependency-unique", site, "A complete dependent, occurrence, target and reason identify one dependency.");
      if (stop !== null) return stop;
    } else {
      const iterator = typeof reason !== "string" || reason === "acquire" || reason === "next" || reason === "close";
      const role = reason === "code" ? "code" : reason === "dispatch" ? "method" : iterator
        || dependency.target.kind === "body" && (reason === "getter" || reason === "setter") ? reason : null;
      if (role !== null) {
        const expected = context.dispatchAt(account, dependency.dependent, dependency.at, role);
        if (expected.kind !== "complete") return expected;
        const chosen = expected.value?.target ?? null;
        const paid = chosen === null ? null : admitSummaryIdentity(chosen, account);
        if (paid !== null) return paid;
        let exact = false;
        if (chosen !== null && expected.value !== null && summaryKey(chosen) === summaryKey(dependency.target)) {
          const read = chargeWork(account, 1);
          if (read !== null) return read;
          if (chosen.kind === "body") {
            const body = context.tirBody(chosen.execution.instance);
            exact = body.signature === expected.value.signature && (role !== "code" || body.captures.length === 0);
          } else exact = iterator && chosen.execution.provided === 0 && context.signatureIdOf(chosen.execution.request) === expected.value.signature;
        }
        if (!exact) {
          const stop = report("dependency-resolves", site, "A dispatch edge retains the independently reached implementation and entry of its actual call.");
          if (stop !== null) return stop;
        } else {
          ++exactDispatches;
          if (target !== undefined) unreached?.delete(target.position);
        }
      } else if (dependency.target.kind === "body" && dependency.target.execution.environment !== undefined) {
        const selected = dependency.target.execution;
        const expected = dependency.reason !== "constructor" && dependency.reason !== "initializer" && dependency.reason !== "call" ? null
          : context.entryPlacementAt(account, dependency.dependent, dependency.at, selected);
        if (expected !== null && expected.kind !== "complete") return expected;
        const chosen = expected?.value == null ? null : { kind: "body", execution: expected.value } satisfies SummaryKey;
        const paid = chosen === null ? null : admitSummaryIdentity(chosen, account);
        if (paid !== null) return paid;
        if (chosen === null || summaryKey(chosen) !== summaryKey(dependency.target)) {
          const stop = report("dependency-resolves", site, "A contextual placement retains the independently reached class and actual entry.");
          if (stop !== null) return stop;
        } else {
          ++exactEntryPlacements;
          if (target !== undefined) unreached?.delete(target.position);
        }
      }
      const entry = chargeResultEntries(account, 1);
      if (entry !== null) return entry;
      edges.add(identity);
    }
  }
  const dispatch = context.dispatchCoverage;
  if (dispatch !== null && dispatch.count !== exactDispatches) {
    const stop = report("dependency-resolves", { kind: "node", at: { kind: "body", value: dispatch.first } },
      "The dependency inventory retains every independently selected dispatch edge exactly once.");
    if (stop !== null) return stop;
  }
  const placements = context.entryPlacementCoverage;
  if (placements !== null && placements.count !== exactEntryPlacements) {
    const stop = report("dependency-resolves", { kind: "node", at: { kind: "body", value: placements.first } },
      "The dependency inventory retains every independently selected contextual placement exactly once.");
    if (stop !== null) return stop;
  }
  if (unreached !== null) for (const operation of unreached.values()) {
    const stop = report("execution-resolves", { kind: "summary", summary: operation },
      "A contextual execution requires an independently verified reaching dependency.");
    if (stop !== null) return stop;
  }
  const connected = stronglyConnectedComponents({ successors }, account);
  if (connected.kind !== "complete") return connected;
  const membership = new Map<number, ComponentCheck>();
  const components: ComponentCheck[] = [];
  for (let position = 0; position < inventory.components.length; position += 1) {
    const row = chargeWork(account, 1) ?? chargeResultEntries(account, 3);
    if (row !== null) return row;
    const component = inventory.components[position];
    if (component === undefined) throw new TypeError("A ready dependency inventory has a dense component vector");
    const site: FactsSite = { kind: "component", component: position };
    const selected: ComponentCheck = { position, component, rows: [], expected: new Set() };
    components.push(selected);
    let selectedCount = 0;
    const input = component.kind === "declared" ? [component.operation] : component.members;
    let expected: number | undefined;
    let exact = input.length !== 0;
    let kind = true;
    for (let ordinal = 0; ordinal < input.length; ordinal += 1) {
      const step = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
      if (step !== null) return step;
      const member = input[ordinal];
      const operation = member !== undefined && validIndex(member, inventory.operations.length) ? inventory.operations[member] : undefined;
      if (member === undefined || operation === undefined || membership.has(member)) { exact = false; continue; }
      membership.set(member, selected);
      selectedCount += 1;
      kind = kind && operation.kind === component.kind;
      const actual = connected.value.componentOf[member];
      if (expected === undefined) expected = actual;
      if (actual !== expected) exact = false;
    }
    const actual = expected === undefined ? undefined : connected.value.components[expected];
    if (!exact || actual === undefined || actual.length !== selectedCount) {
      const stop = report("component-membership-exact", site, "Each component contains exactly one actual full strongly connected member set.");
      if (stop !== null) return stop;
    }
    if (!kind) {
      const stop = report("component-kind-exact", site, "Declared operations bind once; only body executions enter convergence components.");
      if (stop !== null) return stop;
    }
  }
  for (let operation = 0; operation < inventory.operations.length; operation += 1) {
    const row = chargeWork(account, 1);
    if (row !== null) return row;
    const selected = inventory.operations[operation];
    if (selected !== undefined && !membership.has(operation)) {
      const stop = report("component-membership-exact", { kind: "summary", summary: selected }, "Every required operation belongs to exactly one component.");
      if (stop !== null) return stop;
    }
  }
  for (let position = 0; position < sources.length; position += 1) {
    const step = chargeWork(account, 1);
    if (step !== null) return step;
    const source = sources[position];
    const component = source === undefined ? undefined : membership.get(source);
    if (component === undefined) continue;
    const entry = chargeResultEntries(account, 1);
    if (entry !== null) return entry;
    component.rows.push(position);
  }
  let member = 0;
  for (const targets of successors) {
    const step = chargeWork(account, 1);
    if (step !== null) return step;
    const source = membership.get(member);
    member += 1;
    if (source === undefined) continue;
    for (const target of targets) {
      const edge = chargeWork(account, 1);
      if (edge !== null) return edge;
      const dependency = membership.get(target);
      if (dependency === undefined || dependency === source || source.expected.has(dependency.position)) continue;
      const entry = chargeResultEntries(account, 1);
      if (entry !== null) return entry;
      source.expected.add(dependency.position);
    }
  }
  for (const selected of components) {
    const row = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (row !== null) return row;
    const { component, position, rows: expectedRows, expected } = selected;
    const site: FactsSite = { kind: "component", component: position };
    const suppliedRows = component.kind === "body" ? component.rows : [];
    let exactRows = suppliedRows.length === expectedRows.length;
    for (let ordinal = 0; ordinal < suppliedRows.length; ordinal += 1) {
      const step = chargeWork(account, 1);
      if (step !== null) return step;
      if (suppliedRows[ordinal] !== expectedRows[ordinal]) exactRows = false;
    }
    if (!exactRows) {
      const stop = report("component-rows-exact", site, "Each body component retains exactly its dependent occurrence rows in original inventory order.");
      if (stop !== null) return stop;
    }
    const supplied = new Set<number>();
    const dependencies = component.kind === "declared" ? [] : component.dependencies;
    let exact = true, ordered = true;
    for (let ordinal = 0; ordinal < dependencies.length; ordinal += 1) {
      const step = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
      if (step !== null) return step;
      const dependency = dependencies[ordinal];
      if (dependency === undefined || !validIndex(dependency, inventory.components.length) || supplied.has(dependency)) { exact = false; continue; }
      supplied.add(dependency);
      if (!expected.has(dependency)) exact = false;
      if (dependency >= position) ordered = false;
    }
    if (!exact || expected.size !== supplied.size) {
      const stop = report("component-dependencies-exact", site, "Component dependencies are exactly the actual distinct outgoing component targets.");
      if (stop !== null) return stop;
    }
    if (!ordered) {
      const stop = report("component-acyclic", site, "Every component follows all the components whose stable summaries it needs.");
      if (stop !== null) return stop;
    }
  }
  return { kind: "complete", violations };
};
