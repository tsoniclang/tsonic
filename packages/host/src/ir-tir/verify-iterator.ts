import type { DefId, TyId } from "../ids/contract.js";
import type { ForInStatement, ForOfStatement, HirIteratorCall, HirIteratorRead, HirNode } from "../ir-hir/contract.js";
import type { IteratorCallDecision } from "../ir-infer/contract.js";
import type { ConversionDecision, TirBody, TirReadyReadAdmission, TirSemanticVerifierInput, TypedIteration, TypedPhase } from "./contract.js";
import type { TirOccurrenceEmit } from "./verify-occurrences.js";
import { typedValueOf } from "./verify-occurrences.js";
import type { BindingScope, BindingVector, TypeBinding, TypeTerm } from "../ir-types/contract.js";
import { projectSelectedSignature, verifyBindings } from "../ir-types/index.js";

type Loop = ForInStatement<TypedPhase> | ForOfStatement<TypedPhase>;
type MergedInterface = Extract<TypeTerm, { readonly kind: "merged-interface" }>;

function verifyMergedBindings<Stop extends object>(input: TirSemanticVerifierInput, lexical: MergedInterface,
  scope: BindingScope, vector: BindingVector, pay: (work: number) => Stop | null, invalid: () => null): Stop | null {
  const start = pay(7);
  if (start !== null) return start;
  const owner = scope.selfOwners.at(-1);
  if (owner === undefined) return invalid();
  const ownerRead = pay(owner.length);
  if (ownerRead !== null) return ownerRead;
  const nominal = input.nominalOf(owner);
  const definitions = lexical.definitions;
  const argumentsOf = lexical.arguments;
  const classes = vector.classBindings;
  const captures = vector.capturedBindings;
  const capturedParameters = scope.capturedParameters;
  if (nominal?.kind !== "merged-interface" || nominal.definitions.length !== definitions.length
    || nominal.slots.length !== argumentsOf.length || captures.length !== capturedParameters.length
    || scope.classParameters.length !== classes.length) return invalid();
  let fragment = -1;
  for (let position = 0; position < definitions.length; ++position) {
    const row = pay(2);
    if (row !== null) return row;
    const offered = definitions[position];
    const expected = nominal.definitions[position];
    if (offered === undefined || expected === undefined) return invalid();
    const identity = pay(offered.length + expected.length + owner.length);
    if (identity !== null) return identity;
    if (offered !== expected) return invalid();
    if (offered === owner) fragment = position;
  }
  if (fragment < 0) return invalid();
  const matches = (bindings: readonly TypeBinding[], position: number, parameter: DefId, type: TyId): boolean | Stop => {
    const row = pay(3);
    if (row !== null) return row;
    const binding = bindings[position];
    if (binding?.kind !== "bound") return false;
    const offered = binding.parameter;
    const identity = pay(offered.length + parameter.length);
    return identity ?? (offered === parameter && binding.type === type);
  };
  let local = 0;
  let captured = 0;
  for (let position = 0; position < nominal.slots.length; ++position) {
    const read = pay(3);
    if (read !== null) return read;
    const slot = nominal.slots[position];
    const type = argumentsOf[position];
    if (slot === undefined || type === undefined) return invalid();
    if (slot.scope === "local") {
      const parameter = slot.parameters[fragment];
      if (parameter === undefined) return invalid();
      const result = matches(classes, local, parameter, type);
      if (result !== true) return result === false ? invalid() : result;
      ++local;
    } else {
      for (let binder = 0; binder < slot.parameters.length && captured < capturedParameters.length; ++binder) {
        const row = pay(2);
        if (row !== null) return row;
        const parameter = slot.parameters[binder];
        const expected = capturedParameters[captured];
        if (parameter === undefined || expected === undefined) return invalid();
        const identity = pay(parameter.length + expected.length);
        if (identity !== null) return identity;
        if (parameter !== expected) continue;
        const result = matches(captures, captured, parameter, type);
        if (result !== true) return result === false ? invalid() : result;
        ++captured;
      }
    }
  }
  return local === classes.length && captured === captures.length ? null : invalid();
}

export function hasIterationBinding(node: Loop, body: TirBody, storage: TyId): boolean {
  const bindings = node.initializer.kind === "VariableDeclarationList" ? node.initializer.declarations.nodes : null;
  const binding = bindings?.[0];
  const target = binding?.tsonic;
  const local = target !== undefined && "declaration" in target && target.declaration.kind === "local" ? target.declaration.local : null;
  return bindings?.length === 1 && binding?.initializer === null && target !== undefined && "storage" in target
    && target.storage === storage && target.initializer === null && local?.body === body.body
    && body.locals[local.local]?.role === "iteration" && body.locals[local.local]?.storage === storage;
}

export function matchesIterationFit(conversion: ConversionDecision, element: TyId, storage: TyId, body: TirBody): boolean {
  return conversion.kind === "identity" ? element === storage
    : conversion.kind === "deferred" ? body.bindings.kind === "parametric" && conversion.deferred.result === storage
      && conversion.deferred.invocation.rule === "embed" && conversion.deferred.invocation.input.role === "initialization"
      && conversion.deferred.invocation.input.from.type === element && conversion.deferred.invocation.input.to.type === storage
    : conversion.role === "initialization" && conversion.operation.decision.operands.length === 1
      && conversion.operation.decision.operands[0] === element && conversion.operation.decision.result === storage;
}

export function verifyIterator<Stop extends object>(input: TirSemanticVerifierInput, node: Loop, original: HirNode | undefined, body: TirBody,
  plan: Extract<TypedIteration, { readonly role: "iterator" }>, admit: TirReadyReadAdmission<Stop>, emit: TirOccurrenceEmit): Stop | null {
  const pay = (work: number, records = 0) => admit({ kind: "native-signature-proof", work, records });
  const source = pay(12);
  if (source !== null) return source;
  const checked = original?.kind === "ForOfStatement" && original.awaitModifier === null ? original.tsonic.iteration : null;
  const iteration = checked?.kind === "available" ? checked.value : null;
  const calls = plan.calls;
  if (node.kind !== "ForOfStatement" || node.awaitModifier !== null || iteration?.mechanism.kind !== "synchronous-iterator-protocol"
    || iteration.mechanism.execution.kind !== "selected" || iteration.subject !== node.expression.id
    || iteration.iterable !== calls.receiver || iteration.mechanism.source !== calls.receiver
    || typedValueOf(node.expression)?.convertedType !== calls.receiver || !hasIterationBinding(node, body, plan.storage)) {
    emit("protocol-total", node, "an iterator must retain its selected receiver, mechanism and actual iteration binding");
    return null;
  }
  if (!matchesIterationFit(plan.conversion, iteration.element, plan.storage, body))
    emit("protocol-total", node, "an iterator must convert its selected element into its actual binding");
  const execution = iteration.mechanism.execution;

  function verifyCall(readObserved: () => HirIteratorCall, readActual: () => IteratorCallDecision, receiver: TyId, role: string): Stop | null {
    const charged = pay(8);
    if (charged !== null) return charged;
    const observed = readObserved();
    const actual = readActual();
    const endpoint = actual.endpoint;
    const definition = observed.declaration.owner;
    const selected = admit({ kind: "source-declaration", definition });
    if (selected !== null) return selected;
    const declaration = input.declarationOf(definition);
    let belongs = false;
    if (declaration !== null && endpoint.role !== "advertised" && endpoint.declaration === definition
      && observed.member.owner === definition && observed.member.node === observed.declaration.node) {
      for (const candidate of declaration.endpoints) {
        const paid = pay(4);
        if (paid !== null) return paid;
        if (candidate.declaration === definition && candidate.role === endpoint.role
          && candidate.signature === endpoint.signature && candidate.body === endpoint.body) { belongs = true; break; }
      }
    }
    const declared = input.types.signatures[actual.signature];
    if (!belongs || declaration === null || actual.signature !== observed.signature || declared?.kind !== "call"
      || declared.declaration !== definition) {
      emit("protocol-total", node, "an iterator must retain its actual selected " + role + " endpoint and signature");
      return null;
    }
    for (let ordinal = 0; ordinal < declared.parameters.length; ordinal += 1) {
      const paid = pay(2);
      if (paid !== null) return paid;
      const formal = declared.parameters[ordinal];
      if (formal === undefined || formal.kind !== "rest" && !formal.acceptsOmission)
        emit("protocol-total", node, "an iterator cannot invent an argument for its " + role + " method");
    }
    return verifyReceiver(declaration.scope, actual.bindings, receiver, observed.declaringApplication ?? receiver, role);
  }

  function verifyReceiver(scope: BindingScope, vector: BindingVector, receiver: TyId, application: TyId, role: string): Stop | null {
    const runtime = input.types.terms[receiver];
    const lexical = input.types.terms[application];
    const owner = scope.selfOwners.at(-1);
    if (owner !== undefined) {
      const self = vector.selfBindings.at(-1);
      if (self?.owner !== owner || (self.kind === "bound" ? self.type !== receiver : runtime?.kind !== "self" || runtime.owner !== owner))
        emit("protocol-total", node, "an iterator must retain its actual " + role + " receiver binding");
    }
    if (lexical?.kind === "merged-interface") return verifyMergedBindings(input, lexical, scope, vector, pay, () => {
      emit("protocol-total", node, "an iterator cannot substitute a peer " + role + " lexical argument");
      return null;
    });
    if (lexical?.kind === "array" || lexical?.kind === "declared") {
      const length = lexical.kind === "array" ? 1 : lexical.arguments.length;
      if (length !== vector.classBindings.length)
        emit("protocol-total", node, "an iterator must retain its complete " + role + " lexical arguments");
      for (let position = 0; position < length; position += 1) {
        const paid = pay(2);
        if (paid !== null) return paid;
        const bound = vector.classBindings[position];
        const expected = lexical.kind === "array" ? lexical.element : lexical.arguments[position];
        if (bound?.kind !== "bound" || bound.type !== expected)
          emit("protocol-total", node, "an iterator cannot substitute a peer " + role + " lexical argument");
      }
    }
    return null;
  }

  const acquire = verifyCall(() => execution.acquire, () => calls.acquire, calls.receiver, "acquire");
  if (acquire !== null) return acquire;
  const beforeNext = pay(4);
  if (beforeNext !== null) return beforeNext;
  const acquired = input.types.signatures[execution.acquire.signature]?.result;
  if (acquired === undefined) return null;
  const next = verifyCall(() => execution.next, () => calls.next, acquired, "next");
  if (next !== null) return next;

  const sameRead = (left: HirIteratorRead | null, right: HirIteratorRead | null) => left === null || right === null
    ? left === right : left.type === right.type && left.declaration.node === right.declaration.node && left.declaration.owner === right.declaration.owner;
  const list = pay(3);
  if (list !== null) return list;
  const results = plan.results;
  const expected = execution.resultArms;
  const reads = calls.reads;
  let reached = 0;
  function verifyRead(position: number, member: "done" | "value", receiver: TyId, observed: HirIteratorRead | null): Stop | null {
    if (observed === null) return null;
    const paid = pay(5);
    if (paid !== null) return paid;
    const selected = reads[reached++];
    const invalid = () => {
      emit("protocol-total", node, "an iterator result read must retain its own checked declaration and selected getter or property");
      return null;
    };
    if (selected === undefined || selected.arm !== position || selected.member !== member) return invalid();
    const site = observed.declaration;
    const identify = admit({ kind: "source-declaration", definition: site.owner });
    if (identify !== null) return identify;
    const reference = input.declarationSourceOf(site.owner);
    if (reference?.kind !== "item" || reference.value.node !== site.node || reference.value.owner !== site.owner) return invalid();
    const lookup = pay(3 + site.owner.length);
    if (lookup !== null) return lookup;
    const source = input.nodeOf(reference);
    if (source === null || source.id !== site.node) return invalid();
    const getter = selected.getter;
    if (source.kind !== "GetAccessor") return getter === null && (source.kind === "PropertyDeclaration" || source.kind === "PropertySignature"
      || source.kind === "PropertyAssignment" || source.kind === "ShorthandPropertyAssignment") ? null : invalid();
    if (getter === null) return invalid();
    const header = pay(10);
    if (header !== null) return header;
    const endpoint = getter.endpoint;
    const endpoints = source.tsonic.signatures;
    const actual = endpoints.length === 1 ? endpoints[0] : undefined;
    const definition = source.tsonic.definition;
    const declaration = input.declarationOf(site.owner);
    const signature = input.types.signatures[getter.signature];
    if (definition !== site.owner || declaration === null || actual === undefined || actual.role === "advertised"
      || endpoint.declaration !== definition || actual.declaration !== definition || actual.body !== endpoint.body
      || actual.role !== endpoint.role || actual.signature !== endpoint.signature || signature?.kind !== "call"
      || signature.declaration !== definition || signature.parameters.length !== 0 || signature.result !== observed.type) return invalid();
    const bindings = getter.bindings;
    const before = admit({ kind: "bindings", bindings });
    if (before !== null) return before;
    const setup = pay(3, 2);
    if (setup !== null) return setup;
    const checkedBindings = verifyBindings([{ vector: bindings, scope: declaration.scope }], input.types.terms.length, pay);
    if (checkedBindings.kind === "resource-stop") return checkedBindings.stop;
    if (checkedBindings.violations.length !== 0) return invalid();
    const stopped = verifyReceiver(declaration.scope, bindings, receiver, receiver, member);
    if (stopped !== null) return stopped;
    const projection = input.bindingProjection;
    if (projection === undefined) return invalid();
    const debit = (units: number, records: number): { readonly kind: "refused"; readonly stop: Stop } | null => {
      const stop = pay(units, records);
      return stop === null ? null : { kind: "refused", stop };
    };
    const projected = projectSelectedSignature(projection.interner, endpoint.signature, bindings, projection.limits,
      { work: count => debit(count, 0), retain: count => debit(0, count) });
    if (projected.kind === "refused") return projected.stop;
    if (projected.kind === "resource-limit") {
      const limit = admit({ kind: "binding-projection-limit", body: body.body, origin: source.origin, limit: projected });
      if (limit === null) throw new TypeError("An iterator getter signature projection limit requires its actual verification refusal.");
      return limit;
    }
    return projected.value === getter.signature ? null : invalid();
  }
  if (results.length === 0 || results.length !== expected.length)
    emit("protocol-total", node, "an iterator must retain every actual next-result arm");
  for (let position = 0; position < Math.min(results.length, expected.length); position += 1) {
    const paid = pay(12);
    if (paid !== null) return paid;
    const saved = results[position];
    const actual = expected[position];
    if (saved === undefined || actual === undefined) {
      emit("protocol-total", node, "an iterator must retain its next-result arms in checked order");
      continue;
    }
    const originalDone = actual.done;
    const done = saved.done;
    if (saved.type !== actual.type || saved.mayComplete !== actual.mayComplete || !sameRead(saved.value, actual.value)
      || done.kind !== originalDone.kind || (done.kind === "read" && originalDone.kind === "read" &&
        (done.optional !== originalDone.optional || !sameRead(done.member, originalDone.member))))
      emit("protocol-total", node, "an iterator must test and read the value of its own next-result arm");
    const stopped = verifyRead(position, "done", actual.type, originalDone.kind === "read" ? originalDone.member : null)
      ?? verifyRead(position, "value", actual.type, actual.value);
    if (stopped !== null) return stopped;
  }
  if (reached !== reads.length) emit("protocol-total", node, "an iterator retains only reached result reads");
  const closeRead = pay(3);
  if (closeRead !== null) return closeRead;
  const close = calls.close;
  const selected = execution.close;
  if (selected.kind === "none" ? close !== null : close === null || close.optional !== (selected.kind === "optional"))
    emit("protocol-total", node, "an iterator must retain exactly its selected close disposition");
  return selected.kind !== "none" && close !== null ? verifyCall(() => selected.call, () => close.call, acquired, "close") : null;
}
