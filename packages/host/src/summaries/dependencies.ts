import type { DataflowStop } from "../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../dataflow/index.js";
import type { BodyId, LocalId, LocalRef, NodeId, NodeRef } from "../ids/contract.js";
import { encodeKey } from "../ids/index.js";
import type { CallExpression, ElementAccessExpression, PropertyAccessExpression } from "../ir-hir/contract.js";
import { isCalleeWrapper } from "../ir-hir/index.js";
import type { ExecutionDependency, SummaryKey } from "../ir-facts/contract.js";
import { admitSummaryIdentity, dependencyReasonData, summaryKey } from "../ir-facts/index.js";
import type { RuleOutcome } from "../ir-infer/contract.js";
import { intrinsicAwaitRouteOf } from "../ir-infer/index.js";
import type { ResolvedCallee, TirAccessorApplication, TirApplication, TirChapterSyntaxSlot, TirClassConstruction, TirIndirectApplication, TirNode, TirProtocol, TirTypedSyntax, TirVirtualApplication, TypedOperation, TypedPhase } from "../ir-tir/contract.js";
import { chapterSyntaxSlots, layoutBindingOf, readChapterSyntaxSlot, tirBodySyntaxOf } from "../ir-tir/index.js";
import type { BodyEntrySelection, Execution, ReachedClass, ReachedInput } from "../ir-types/contract.js";
import { sameInstance } from "../ir-types/index.js";
import type { DependenciesOf } from "./contract.js";

function selected<Value>(outcome: RuleOutcome<Value>): Value {
  if (outcome.kind !== "decided") throw new TypeError("Dependency discovery requires completed typed selection.");
  return outcome.decision;
}

function callableSyntax(node: TirNode): boolean {
  switch (node.kind) {
    case "FunctionDeclaration": case "FunctionExpression": case "ArrowFunction":
    case "MethodDeclaration": case "Constructor": case "GetAccessor": case "SetAccessor":
      return true;
    default: return false;
  }
}

interface FormalRead {
  readonly input: ReachedInput;
  exposed: boolean;
}

type PendingFormalDispatch = { readonly at: NodeRef } & (
  | { readonly kind: "class"; readonly call: CallExpression<TypedPhase>; readonly application: TirVirtualApplication }
  | { readonly kind: "code"; readonly call: CallExpression<TypedPhase>; readonly application: TirIndirectApplication; readonly local: LocalRef }
  | { readonly kind: "accessor"; readonly node: PropertyAccessExpression<TypedPhase> | ElementAccessExpression<TypedPhase>;
    readonly role: "getter" | "setter"; readonly application: TirAccessorApplication }
);

const noFormalClass = (): null => null;

export const dependenciesOf: DependenciesOf = (deps, input) => {
  const { account } = deps;
  const setup = chargeWork(account, 1) ?? chargeResultEntries(account, 6);
  if (setup !== null) return setup;
  const current: SummaryKey = { kind: "body", execution: input.execution };
  const identities = admitSummaryIdentity(current, account)
    ?? admitSummaryIdentity({ kind: "body", execution: {
      instance: { body: input.tir.body, bindings: input.tir.bindings }, provided: input.execution.provided,
    } }, account);
  if (identities !== null) return identities;
  if (!sameInstance(input.execution.instance, { body: input.tir.body, bindings: input.tir.bindings }))
    throw new TypeError("Dependency discovery retains the actual selected typed body instance.");
  const operations: SummaryKey[] = [current];
  const dependencies: ExecutionDependency[] = [];
  const known = new Set([summaryKey(current)]);
  const occurrences = new Set<string>();
  const formalRows = input.execution.environment?.formals;
  let formalReads: Map<LocalId, FormalRead> | null = null;
  let formalOperands: Set<NodeId> | null = null;
  let pendingFormals: PendingFormalDispatch[] | null = null;
  const expose = (local: LocalRef): void => {
    if (local.body !== input.tir.body) return;
    const row = formalReads?.get(local.local);
    if (row !== undefined) row.exposed = true;
  };
  const add = (at: NodeRef, reason: ExecutionDependency["reason"], target: SummaryKey): DataflowStop | null => {
    if (formalReads !== null && target.kind === "body") {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const captures = deps.capturesOf(target.execution.instance.body);
      if (captures === null) throw new TypeError("Contextual dependency discovery requires the actual target capture slots.");
      for (let index = 0; index < captures.length; index += 1) {
        const row = chargeWork(account, 1);
        if (row !== null) return row;
        const captured = captures[index];
        if (captured === undefined) throw new TypeError("Ready target captures are dense.");
        expose(captured);
      }
    }
    const stop = admitSummaryIdentity(target, account) ?? chargeWork(account, 1);
    if (stop !== null) return stop;
    const key = summaryKey(target);
    if (!known.has(key)) {
      const growth = chargeResultEntries(account, 2);
      if (growth !== null) return growth;
      known.add(key);
      operations.push(target);
    }
    if (typeof reason !== "string") {
      const paid = chargeWork(account, 2);
      if (paid !== null) return paid;
    }
    const occurrence = encodeKey([at.node, dependencyReasonData(reason), key]);
    if (occurrences.has(occurrence)) return null;
    const growth = chargeResultEntries(account, 6);
    if (growth !== null) return growth;
    occurrences.add(occurrence);
    dependencies.push({ dependent: input.execution, at, reason, target });
    return null;
  };
  const entries = (at: NodeRef, reason: ExecutionDependency["reason"], values: readonly SummaryKey[] | null): DataflowStop | null => {
    const stopped = accountFailure(account);
    if (stopped !== null) return stopped;
    if (values === null) throw new TypeError("The actual selected dependency requires its complete ready operation/entry association.");
    for (let position = 0; position < values.length; position += 1) {
      const row = chargeWork(account, 1);
      if (row !== null) return row;
      const value = values[position];
      if (value === undefined) throw new TypeError("Ready selected operation entries are dense.");
      const stop = add(at, reason, value);
      if (stop !== null) return stop;
    }
    return null;
  };
  const callee = (at: NodeRef, value: ResolvedCallee, reason: ExecutionDependency["reason"],
    call: CallExpression<TypedPhase> | null): DataflowStop | null => {
    const lookup = chargeWork(account, 1);
    if (lookup !== null) return lookup;
    const target = deps.calleeAt(at, value, call);
    const stopped = accountFailure(account);
    if (stopped !== null) return stopped;
    if (target === null) throw new TypeError("A selected callee requires its actual complete request and provided entry.");
    if (value.activation !== null && (target.kind !== "body" || !sameInstance(target.execution.instance, value.activation)))
      throw new TypeError("The selected callee entry belongs to its actual activation body.");
    if (target.kind === "declared" && target.execution.request.definition !== value.decision.api.declaration)
      throw new TypeError("A declared dependency retains the selected API declaration.");
    return add(at, reason, target);
  };
  const initializer = (at: NodeRef, body: BodyId): DataflowStop | null => {
    const lookup = chargeWork(account, 1);
    if (lookup !== null) return lookup;
    const target = deps.initializerAt(at, body);
    const stopped = accountFailure(account);
    if (stopped !== null) return stopped;
    if (target === null || target.kind !== "body" || target.execution.instance.body !== body)
      throw new TypeError("An executed initializer requires its actual selected body and offered entry.");
    return add(at, "initializer", target);
  };
  const application = (at: NodeRef, value: TirApplication, reason: ExecutionDependency["reason"],
    call: CallExpression<TypedPhase> | null): DataflowStop | null => {
    if ("kind" in value && value.kind === "indirect") return null;
    if ("kind" in value) throw new TypeError("Only an actual call occurrence can supply a virtual application.");
    const stop = callee(at, value.callee, reason, call);
    if (stop !== null) return stop;
    for (let position = 0; position < value.arguments.length; position += 1) {
      const row = chargeWork(account, 1);
      if (row !== null) return row;
      const argument = value.arguments[position];
      if (argument === undefined) throw new TypeError("A ready application has dense argument transport.");
      if (argument.kind !== "omitted" || argument.value.kind !== "initializer") continue;
      const lookup = chargeWork(account, 1);
      if (lookup !== null) return lookup;
      const target = deps.initializerAt(at, { instance: argument.value.instance, parameter: argument.parameter, callee: value.callee });
      const stopped = accountFailure(account);
      if (stopped !== null) return stopped;
      if (target === null || target.kind !== "body" || !sameInstance(target.execution.instance, argument.value.instance))
        throw new TypeError("An omitted default retains its actual selected initializer instance and entry.");
      const added = add(at, "initializer", target);
      if (added !== null) return added;
    }
    return null;
  };
  const construction = (at: NodeRef, value: TirClassConstruction): DataflowStop | null => {
    const receiver = chargeWork(account, 1);
    if (receiver !== null) return receiver;
    const allocation = value.decision.execution.kind === "allocation";
    if (allocation) {
      const stop = deps.allocatedClass(value);
      if (stop !== null) return stop;
    }
    let reachedClass: ReachedClass | undefined = allocation ? undefined : input.execution.environment?.receiver ?? undefined;
    const reachedType = reachedClass?.type ?? value.receiver.storage;
    for (let position = 0; position < value.steps.length; position += 1) {
      const row = chargeWork(account, 1);
      if (row !== null) return row;
      const step = value.steps[position];
      if (step === undefined) throw new TypeError("A selected construction plan has dense ordered placements.");
      const room = chargeResultEntries(account, step.kind === "initialize-field" ? 2 : 1);
      if (room !== null) return room;
      const entry: BodyEntrySelection = step.kind === "initialize-field" ? { instance: step.initializer, provided: 0 } : step.execution;
      const scoped = chargeWork(account, 1);
      if (scoped !== null) return scoped;
      const bindings = entry.instance.bindings;
      const lexical = bindings.kind === "instantiated" ? bindings.bindings.selfBindings.at(-1) : undefined;
      if (lexical?.kind !== "bound")
        throw new TypeError("A selected construction placement retains its actual lexical class receiver.");
      let execution: Execution = entry;
      if (lexical.type !== reachedType) {
        if (reachedClass === undefined) {
          const scope = chargeWork(account, 2) ?? chargeResultEntries(account, 1);
          if (scope !== null) return scope;
          if (allocation) {
            const target = value.decision.target;
            reachedClass = { type: reachedType, bindings: target.inherited[0]?.bindings ?? target.bindings };
          } else {
            const owner = input.execution.instance.bindings;
            if (owner.kind !== "instantiated")
              throw new TypeError("A base placement requires its actual instantiated receiver scope.");
            reachedClass = { type: reachedType, bindings: owner.bindings };
          }
        }
        const qualified = chargeWork(account, 2) ?? chargeResultEntries(account, 3);
        if (qualified !== null) return qualified;
        execution = { instance: entry.instance, provided: entry.provided, environment: { receiver: reachedClass, formals: [] } };
      }
      const stop = add(at, step.kind === "initialize-field" ? "initializer" : "constructor", { kind: "body", execution });
      if (stop !== null) return stop;
    }
    return null;
  };
  const operation = (at: NodeRef, value: TypedOperation): DataflowStop | null => {
    const identity = value.decision.operation;
    if (identity.kind === "class-test") return chargeWork(account, 1) ?? deps.testedClass(identity.target);
    if (identity.kind !== "library" && identity.kind !== "core" && identity.kind !== "protocol") return null;
    if (identity.kind === "protocol" && identity.protocol === "await" && value.decision.execution.kind === "suspension") {
      const stop = chargeWork(account, 18);
      if (stop !== null) return stop;
      if (intrinsicAwaitRouteOf(value.decision) !== null) return null;
    }
    const lookup = chargeWork(account, 1);
    return lookup ?? entries(at, "protocol", deps.operationEntriesAt(at, value));
  };
  const protocol = (at: NodeRef, value: TirProtocol): DataflowStop | null => {
    for (let position = 0; position < value.steps.length; position += 1) {
      const row = chargeWork(account, 1);
      if (row !== null) return row;
      const step = value.steps[position];
      if (step === undefined) throw new TypeError("A selected protocol has dense steps.");
      const stop = step.callee === null ? operation(at, step.operation) : callee(at, step.callee, "protocol", null);
      if (stop !== null) return stop;
    }
    return null;
  };
  const observeOperand = (node: TirNode): DataflowStop | null => {
    if (node.kind !== "Identifier" || node.tsonic.role !== "value" || node.tsonic.resolution.kind !== "local") return null;
    const local = node.tsonic.resolution.local;
    if (local.body !== input.tir.body || formalReads?.get(local.local)?.input.kind !== "code") return null;
    const retained = chargeResultEntries(account, formalOperands === null ? 2 : 1);
    if (retained !== null) return retained;
    (formalOperands ??= new Set()).add(node.id);
    return null;
  };
  let selectedTarget = false;
  const visit = (node: TirNode, accountedTarget: boolean, literalMember: boolean): DataflowStop | null => {
    const at: NodeRef = { body: input.tir.body, node: node.id };
    switch (node.kind) {
      case "Identifier": case "PrivateIdentifier": case "QualifiedName": {
        const name = node.tsonic;
        if (formalReads !== null && (name.role === "value" || name.role === "assignment-target" || name.role === "shorthand-value")
          && name.resolution.kind === "local") {
          const read = chargeWork(account, 1);
          if (read !== null) return read;
          if (name.role !== "value" || formalOperands?.has(node.id) !== true) expose(name.resolution.local);
        }
        if ((name.role === "value" || name.role === "shorthand-value") && name.resolution.kind === "definition") {
          if (accountedTarget) return null;
          const lookup = chargeWork(account, 1);
          if (lookup !== null) return lookup;
          const values = deps.callableEntriesAt(at, name.resolution.definition);
          return entries(at, "activation", values);
        }
        return null;
      }
      case "CallExpression": case "TaggedTemplateExpression": case "NewExpression": {
        const phase = node.tsonic;
        if ("classConstruction" in phase) {
          selectedTarget = true;
          return construction(at, phase.classConstruction);
        }
        if (node.kind === "CallExpression" && "operation" in phase && phase.operation?.kind === "decided") {
          const operation = phase.operation.decision.decision.operation;
          if (operation.kind === "pointer-address" || operation.kind === "pointer-read" || operation.kind === "pointer-write" || operation.kind === "unsafe-context") {
            selectedTarget = true;
            return null;
          }
        }
        if (!("application" in phase)) return null;
        const applied = selected(phase.application);
        let stop: DataflowStop | null;
        if ("kind" in applied && applied.kind === "virtual" && node.kind === "CallExpression") {
          const lookup = chargeWork(account, 1);
          if (lookup !== null) return lookup;
          if (formalReads !== null) {
            const retained = chargeResultEntries(account, pendingFormals === null ? 5 : 3);
            if (retained !== null) return retained;
            (pendingFormals ??= []).push({ kind: "class", at, call: node, application: applied });
            (formalOperands ??= new Set()).add(applied.callee.receiver);
            stop = null;
          } else {
            const ready = deps.virtualAt(at, node, applied, noFormalClass);
            stop = ready.kind === "complete" ? add(at, "dispatch", ready.value) : ready;
          }
        } else if ("kind" in applied && applied.kind === "indirect" && node.kind === "CallExpression") {
          const read = chargeWork(account, 1);
          if (read !== null) return read;
          let target = node.expression;
          if (target.id !== applied.callee.operand) throw new TypeError("An indirect call retains its evaluated callee operand.");
          while (isCalleeWrapper<TypedPhase>(target)) {
            const child = chargeWork(account, 1);
            if (child !== null) return child;
            target = target.expression;
          }
          if (target.kind === "CallExpression") {
            const ready = deps.codeAt(at, node, applied, null);
            if (ready.kind !== "complete") return ready;
            if (ready.value !== null) return add(at, "code", ready.value);
          } else if (target.kind === "Identifier" && target.tsonic.role === "value") {
            const resolution = target.tsonic.resolution;
            if (resolution.kind === "static" || resolution.kind === "local" && resolution.local.body !== input.tir.body) {
              const ready = deps.codeAt(at, node, applied, null);
              if (ready.kind !== "complete") return ready;
              if (ready.value !== null) return add(at, "code", ready.value);
            } else if (resolution.kind === "local") {
              const local = resolution.local;
              if (formalReads?.get(local.local)?.input.kind === "code") {
                const retained = chargeResultEntries(account, pendingFormals === null ? 5 : 3);
                if (retained !== null) return retained;
                (pendingFormals ??= []).push({ kind: "code", at, call: node, application: applied, local });
                (formalOperands ??= new Set()).add(target.id);
              } else {
                const lookup = chargeWork(account, 1);
                if (lookup !== null) return lookup;
                const storage = input.tir.locals[local.local];
                if (storage?.role === "binding" && !storage.mutable) {
                  const ready = deps.codeAt(at, node, applied, null);
                  if (ready.kind !== "complete") return ready;
                  if (ready.value !== null) return add(at, "code", ready.value);
                }
              }
            }
          }
          stop = null;
        } else stop = application(at, applied, "call", node.kind === "CallExpression" ? node : null);
        if (stop !== null) return stop;
        selectedTarget = !("kind" in applied) || applied.kind === "virtual";
        return null;
      }
      case "Decorator": return application(at, selected(node.tsonic.application), "call", null);
      case "MethodDeclaration": {
        if (!literalMember) return null;
        const ready = deps.literalMethodAt(at, node);
        return ready.kind !== "complete" ? ready : ready.value === null ? null : add(at, "formation", ready.value);
      }
      case "ArrowFunction": case "FunctionExpression": {
        const closure = node.tsonic.closure;
        if (closure.kind === "allocated-reference") {
          const paid = chargeWork(account, 4) ?? chargeResultEntries(account, 2);
          if (paid !== null) return paid;
          const { instance, provided, binding } = closure.operation.decision.operation;
          const receiver = binding === "receiver" ? input.execution.environment?.receiver : null;
          if (receiver == null) return add(at, "formation", { kind: "body", execution: { instance, provided } });
          const retained = chargeResultEntries(account, 2);
          return retained ?? add(at, "formation", { kind: "body", execution: { instance, provided, environment: { receiver, formals: [] } } });
        }
        if (formalReads === null) return null;
        const captures = selected(closure).captures;
        for (let index = 0; index < captures.length; index += 1) {
          const paid = chargeWork(account, 1);
          if (paid !== null) return paid;
          const capture = captures[index];
          if (capture === undefined) throw new TypeError("Ready closure captures are dense.");
          if (capture.capture === "captured-location") expose(capture.local);
        }
        return null;
      }
      case "PropertyAccessExpression": case "ElementAccessExpression": {
        const value = node.tsonic;
        if ("index" in value || value.role !== "value" && value.role !== "assignment-target") return null;
        const member = selected(value.selection);
        if (member.decision.location.kind !== "accessor") return null;
        const accessor = (role: "getter" | "setter"): DataflowStop | null => {
          const lookup = chargeWork(account, 1);
          if (lookup !== null) return lookup;
          const application = member[role];
          if (application === null) throw new TypeError("A reached accessor needs its actual selected role.");
          if (formalReads !== null && member.decision[role]?.role === "api-body") {
            const keep = chargeResultEntries(account, pendingFormals === null ? 5 : 3);
            if (keep !== null) return keep;
            (pendingFormals ??= []).push({ kind: "accessor", at, node, role, application });
            (formalOperands ??= new Set()).add(node.expression.id);
            return null;
          }
          const target = deps.accessorAt(at, node, role, application, noFormalClass);
          return target.kind === "complete" ? add(at, role, target.value) : target;
        };
        const read = value.role === "value" || value.access.kind === "read-write";
        const getter = read ? accessor("getter") : null;
        if (getter !== null) return getter;
        return value.role === "assignment-target" ? accessor("setter") : null;
      }
      case "VariableDeclaration":
        return !("initializer" in node.tsonic) || node.tsonic.initializer === null || layoutBindingOf(node.initializer) !== null ? null : initializer(at, node.tsonic.initializer);
      case "PropertyDeclaration":
        return node.tsonic.placement !== "static" || node.tsonic.initializer === null ? null : initializer(at, node.tsonic.initializer);
      case "ClassStaticBlockDeclaration": return initializer(at, node.tsonic.template.body);
      case "BindingElement":
        return node.tsonic.role !== "field-binding" || node.tsonic.present === null || node.tsonic.initializer === null
          ? null : initializer(at, node.tsonic.initializer);
      case "SpreadElement": return "role" in node.tsonic ? null : protocol(at, selected(node.tsonic.protocol));
      case "YieldExpression": case "AwaitExpression": return protocol(at, selected(node.tsonic.protocol));
      case "ForInStatement": case "ForOfStatement": {
        const plan = node.tsonic;
        if (plan.role === "protocol") return protocol(at, selected(plan.protocol));
        if (plan.role === "iterator") {
          if (node.kind !== "ForOfStatement") throw new TypeError("A selected iterator belongs to its actual for-of loop.");
          const first = chargeWork(account, 2);
          if (first !== null) return first;
          const calls = plan.calls;
          const acquire = deps.iteratorAt(at, node, calls.acquire);
          if (acquire.kind !== "complete") return acquire;
          const acquired = add(at, "acquire", acquire.value.acquisition) ?? chargeWork(account, 1);
          if (acquired !== null) return acquired;
          const next = acquire.value.onIterator("next", calls.next);
          if (next.kind !== "complete") return next;
          const advanced = add(at, "next", next.value) ?? chargeWork(account, 1);
          if (advanced !== null) return advanced;
          const reads = calls.reads;
          for (let position = 0; position < reads.length; ++position) {
            const paid = chargeWork(account, 1);
            if (paid !== null) return paid;
            const read = reads[position];
            if (read === undefined) throw new TypeError("An iterator must retain each selected result read in order.");
            const resolved = acquire.value.onResult(position, read);
            if (resolved.kind !== "complete") return resolved;
            if (resolved.value !== null) {
              const kept = add(at, resolved.value.role, resolved.value.target);
              if (kept !== null) return kept;
            }
          }
          const beforeClose = chargeWork(account, 1);
          if (beforeClose !== null) return beforeClose;
          const close = calls.close;
          if (close !== null) {
            const read = chargeWork(account, 1);
            if (read !== null) return read;
            const closed = acquire.value.onIterator("close", close.call);
            if (closed.kind !== "complete") return closed;
            const kept = add(at, "close", closed.value);
            if (kept !== null) return kept;
          }
        }
        return plan.conversion.kind === "convert" || plan.conversion.kind === "backed-convert"
          ? operation(at, plan.conversion.operation) : null;
      }
      case "BinaryExpression": {
        const binary = node.tsonic;
        if (binary.role === "comparison" && formalReads !== null) {
          const paid = chargeWork(account, 2);
          if (paid !== null) return paid;
          const stopped = observeOperand(node.left) ?? observeOperand(node.right);
          if (stopped !== null) return stopped;
        }
        if (binary.role === "arithmetic" || binary.role === "comparison") return operation(at, selected(binary.operation));
        return binary.role === "assignment" && binary.calculation !== null ? operation(at, selected(binary.calculation)) : null;
      }
      case "PrefixUnaryExpression":
        return node.tsonic.role === "value" || node.tsonic.role === "update" ? operation(at, selected(node.tsonic.operation)) : null;
      case "TypeOfExpression": {
        const stopped = formalReads === null ? null : chargeWork(account, 1) ?? observeOperand(node.expression);
        return stopped ?? operation(at, selected(node.tsonic.operation));
      }
      case "PostfixUnaryExpression": case "DeleteExpression": case "VoidExpression":
        return operation(at, selected(node.tsonic.operation));
      case "TemplateExpression": return operation(at, selected(node.tsonic.operation));
      case "ArrayLiteralExpression": case "ObjectLiteralExpression":
        return node.tsonic.role === "value" ? operation(at, selected(node.tsonic.construction)) : null;
      default: return null;
    }
  };
  if (input.tir.params.length !== 0) {
    const lookup = chargeWork(account, 1);
    if (lookup !== null) return lookup;
    const signature = deps.signatureOf(input.tir.signature);
    const stopped = accountFailure(account);
    if (stopped !== null) return stopped;
    if (signature.id !== input.tir.signature)
      throw new TypeError("Default discovery retains the actual selected signature.");
    let parameterIndex = 0;
    let contextIndex = 0;
    for (let position = 0; position < input.tir.params.length; position += 1) {
      const headerRead = chargeWork(account, 1);
      if (headerRead !== null) return headerRead;
      const header = input.tir.params[position];
      if (header === undefined) throw new TypeError("Ready execution parameter headers are dense.");
      const parameter = header.tsonic;
      if (parameter.role === "this") continue;
      const formalRead = chargeWork(account, 1);
      if (formalRead !== null) return formalRead;
      const formal = signature.parameters[parameterIndex];
      if (formal === undefined || formal.declaration !== parameter.declaration)
        throw new TypeError("An execution header retains its actual selected formal position.");
      if (formalRows !== undefined && contextIndex < formalRows.length) {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        const row = formalRows[contextIndex];
        if (row === undefined) throw new TypeError("An execution's contextual formal slots are dense.");
        if (row.formal === parameterIndex) {
          const retained = chargeResultEntries(account, formalReads === null ? 3 : 2);
          if (retained !== null) return retained;
          if (parameter.local === null || parameter.local.body !== input.tir.body
            || formal.passing !== "by-value" || parameterIndex >= input.execution.provided)
            throw new TypeError("A contextual formal must retain its supplied by-value local.");
          (formalReads ??= new Map<LocalId, FormalRead>()).set(parameter.local.local, { input: row, exposed: false });
          contextIndex += 1;
        }
      }
      if (parameterIndex >= input.execution.provided && parameter.initializer !== null) {
        if (!formal.acceptsOmission)
          throw new TypeError("An executed default requires the selected formal's actual omission capability.");
        const stop = initializer({ body: input.tir.body, node: header.id }, parameter.initializer);
        if (stop !== null) return stop;
      }
      parameterIndex += 1;
    }
    if (parameterIndex !== signature.parameters.length)
      throw new TypeError("Execution headers retain every actual selected ordinary formal.");
    if (contextIndex !== (formalRows?.length ?? 0))
      throw new TypeError("Execution headers retain every reached formal input.");
  }
  const stack: { readonly children: Iterator<TirChapterSyntaxSlot>; readonly callable: boolean; readonly placed: boolean;
    readonly target: boolean; readonly targetField: string; readonly literal: boolean }[] = [];
  let subject: TirTypedSyntax | null = tirBodySyntaxOf(input.tir.root);
  let accountedTarget = false;
  let literalMember = false;
  while (subject !== null || stack.length !== 0) {
    if (subject !== null) {
      const admission = chargeWork(account, 1);
      if (admission !== null) return admission;
      selectedTarget = false;
      const node: TirNode | null = subject.kind === "ordinary" ? subject.node : null;
      if (node?.kind === "EnumDeclaration" || node?.kind === "CallExpression" && "layout" in node.tsonic) {
        subject = null;
        continue;
      }
      const growth = chargeResultEntries(account, 4);
      if (growth !== null) return growth;
      const stop = node === null ? null : visit(node, accountedTarget, literalMember);
      if (stop !== null) return stop;
      const placed = subject.kind === "formal" || (node?.kind === "VariableDeclaration" || node?.kind === "PropertyDeclaration" || node?.kind === "BindingElement")
        && "initializer" in node.tsonic && node.tsonic.initializer !== null;
      stack.push({ children: chapterSyntaxSlots(subject)[Symbol.iterator](),
        callable: node !== null && (node.kind === "ClassStaticBlockDeclaration" || callableSyntax(node)),
        placed, target: node !== null && isCalleeWrapper<TypedPhase>(node) ? accountedTarget : selectedTarget,
        literal: node?.kind === "ObjectLiteralExpression",
        targetField: node?.kind === "TaggedTemplateExpression" ? "tag" : "expression" });
      subject = null;
    }
    const frame = stack[stack.length - 1];
    if (frame === undefined) throw new TypeError("Dependency traversal retains an actual charged frame.");
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const child = frame.children.next();
    if (child.done) stack.pop();
    else {
      const field = child.value.fields[0];
      if (frame.placed && field === "initializer" || frame.callable && (field === "parameters" || field === "body")) continue;
      const next = readChapterSyntaxSlot(child.value);
      if (next === null || next.kind === "checked" || next.kind === "ready-callable") continue;
      accountedTarget = field === frame.targetField && frame.target;
      literalMember = frame.literal && field === "properties";
      subject = next;
    }
  }
  const finishFormals = (pending: readonly PendingFormalDispatch[] | null): DataflowStop | null => {
    if (pending === null) return null;
    const stable = (local: LocalRef): ReachedInput | null => {
      const row = local.body === input.tir.body ? formalReads?.get(local.local) : undefined;
      return row === undefined || row.exposed ? null : row.input;
    };
    const formalClassOf = (local: LocalRef) => {
      const actual = stable(local);
      return actual?.kind === "class" ? actual.reached : null;
    };
    for (let index = 0; index < pending.length; index += 1) {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const row = pending[index];
      if (row === undefined) throw new TypeError("Pending contextual dispatch slots are dense.");
      const { at } = row;
      let ready;
      if (row.kind === "class") ready = deps.virtualAt(at, row.call, row.application, formalClassOf);
      else if (row.kind === "accessor") ready = deps.accessorAt(at, row.node, row.role, row.application, formalClassOf);
      else {
        const actual = stable(row.local);
        if (actual?.kind !== "code") continue;
        ready = deps.codeAt(at, row.call, row.application, actual.reached);
      }
      if (ready.kind !== "complete") return ready;
      if (ready.value === null) throw new TypeError("A contextual call retains its admitted entry.");
      const added = add(at, row.kind === "accessor" ? row.role : row.kind === "class" ? "dispatch" : "code", ready.value);
      if (added !== null) return added;
    }
    return null;
  };
  const pending = finishFormals(pendingFormals);
  if (pending !== null) return pending;
  return { kind: "complete", value: { operations, dependencies } };
};
