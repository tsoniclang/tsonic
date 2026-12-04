import type { BodyId, DefId, ItemNodeRef, NodeId, SigId, TyId } from "../ids/contract.js";
import type { CallExpression, HirNode, NewExpression } from "../ir-hir/contract.js";
import { nativeConstructorArgumentsOf } from "../ir-hir/index.js";
import type { ArtifactBindings, BindingVector, BodyInstance } from "../ir-types/contract.js";
import { artifactBindingsKey, sameInstance } from "../ir-types/index.js";
import type { TirBody, TirReadyReadAdmission, TirSemanticVerifierInput, TypedPhase } from "./contract.js";
import { visitConstructionPlacements } from "./class-construction.js";
import { verifyBoundReferenceImage } from "./bound-type-image.js";
import { verifySelectedArgumentTransport } from "./verify-applications.js";
import { typedValueOf } from "./verify-occurrences.js";
import type { TirOccurrenceEmit } from "./verify-occurrences.js";

const sameItem = (left: ItemNodeRef, right: ItemNodeRef): boolean => left.owner === right.owner && left.node === right.node;

export function verifyConstruction<Stop extends object>(input: TirSemanticVerifierInput, body: TirBody,
  node: CallExpression<TypedPhase> | NewExpression<TypedPhase>, original: HirNode | undefined,
  sources: { readonly get: (node: NodeId) => HirNode | undefined },
  admit: TirReadyReadAdmission<Stop>, emit: TirOccurrenceEmit): Stop | null {
  const start = admit({ kind: "row" });
  if (start !== null) return start;
  const reject = (detail: string): null => { emit("call-endpoints", node, detail); return null; };
  const phase = node.tsonic;
  if (!("classConstruction" in phase))
    return reject("A base initializer must retain its distinct class construction plan.");
  const { decision, receiver, arguments: arguments_, steps } = phase.classConstruction;
  const { selection, target, execution, appliedSignature, derivedFieldInitialization } = decision;
  const actual = original?.kind === node.kind && original.tsonic.application.kind === "available" ? original.tsonic.application.value : null;
  const allocated = node.kind === "NewExpression";
  const facts = input.selectedNativeFacts;
  if (actual === null || actual.kind !== (allocated ? "construct" : "base-initialization") || actual.selection === null
    || actual.resolvedSignature.kind !== "available" || actual.resolvedSignature.value === null
    || !sameItem(selection.targetClass, actual.selection.targetClass) || selection.originalSignature !== actual.selection.originalSignature
    || !sameItem(selection.originalOwner, actual.selection.originalOwner) || !sameItem(target.owner, selection.originalOwner)
    || allocated !== (execution.kind === "allocation") || facts.constructionIdentity !== "available"
    || derivedFieldInitialization !== facts.derivedFieldInitialization)
    return reject("A construction must retain the actual checked class, offer, constructor owner and native policy.");
  const lexical = body.bindings.kind === "instantiated" ? body.bindings.bindings : null;
  const paired = admit({ kind: "source-field-proof", work: 1, records: 6 });
  if (paired !== null) return paired;
  const selectionImage = verifyBoundReferenceImage(input, body.body, node.origin,
    { types: [actual.selection.instance], signatures: [actual.selection.offer, actual.resolvedSignature.value] },
    { types: [selection.instance], signatures: [selection.offer, appliedSignature] }, lexical, admit);
  if (selectionImage === false) return reject("A construction must retain the actual bound image of the checked class and signatures.");
  if (selectionImage !== null) return selectionImage;
  if (target.receiver !== selection.instance) {
    if (original?.kind !== "NewExpression" || node.kind !== "NewExpression" || target.inherited.length !== 0
      || actual.candidates.kind !== "available")
      return reject("A refined constructor receiver needs its own inferred checked allocation.");
    const qualified = admit({ kind: "native-signature-proof", work: 4 + body.body.length, records: 0 });
    if (qualified !== null) return qualified;
    const authored = input.checkedBodyOf(body.body, admit);
    if (authored.kind !== "complete") return authored.stop;
    const candidates = authored.value?.candidateLists[actual.candidates.value]?.candidates;
    const candidate = candidates?.length === 1 ? candidates[0] : undefined;
    const signature = input.types.signatures[actual.selection.originalSignature];
    const applied = input.types.signatures[actual.resolvedSignature.value];
    const native = input.types.terms[target.receiver];
    if (candidate === undefined || signature === undefined || applied === undefined
      || native?.kind !== "declared" || native.definition !== selection.targetClass.owner || native.facet !== "instance" || native.extent !== null)
      return reject("A refined constructor receiver needs its independently checked candidate and actual native class.");
    const proof = nativeConstructorArgumentsOf({ at: { body: body.body, node: node.id }, syntax: original, candidate,
      original: signature, applied, terms: input.types.terms, operandType: (position, reference) => {
        const arguments_ = node.arguments;
        const operand = arguments_ === null || "kind" in arguments_ ? undefined : arguments_.nodes[position];
        return reference.body === body.body && operand?.id === reference.node ? typedValueOf(operand)?.convertedType ?? null : null;
      } }, (work, records) => admit({ kind: "native-signature-proof", work, records }));
    if (proof.kind === "resource-stop") return proof.stop;
    if (proof.kind !== "refined" || proof.arguments.length !== native.arguments.length)
      return reject("A refined constructor receiver needs its actual solved binder vector.");
    for (let position = 0; position < proof.arguments.length; position += 1) {
      const row = admit({ kind: "row" });
      if (row !== null) return row;
      if (proof.arguments[position] !== native.arguments[position])
        return reject("A refined constructor receiver cannot borrow an argument from another binder.");
    }
  }
  if (execution.kind === "allocation") {
    if (!sameItem(receiver.declaration, selection.targetClass) || receiver.storage !== target.receiver || phase.type !== target.receiver
      || execution.failure !== (facts.allocationFailure === "abort" ? "abort" : "unwind"))
      return reject("An allocation must use its own selected class and native failure without a different receiver.");
  } else {
    const completion = input.types.terms[execution.completion];
    const lexical = body.classReceiver;
    if (node.kind !== "CallExpression" || node.expression.kind !== "SuperKeyword" || node.expression.tsonic.role !== "super"
      || lexical === undefined || !sameItem(receiver.declaration, lexical.declaration) || receiver.storage !== lexical.storage
      || node.expression.tsonic.base !== target.receiver || node.expression.tsonic.owner !== lexical.declaration.owner
      || node.expression.tsonic.type !== receiver.storage || phase.type !== execution.completion
      || completion?.kind !== "intrinsic" || completion.intrinsic !== "void")
      return reject("Base initialization must use the existing lexical receiver and complete without an allocation.");
  }
  const room = (work: number): Stop | null => admit({ kind: "source-field-proof", work, records: 0 });
  const checkedClass = (at: ItemNodeRef) => input.nodeOf({ kind: "item", value: at });
  const classInstance = (instance: TyId, owner: DefId, vector: BindingVector): Stop | false | null => {
    const read = room(2 + owner.length);
    if (read !== null) return read;
    const type = input.types.terms[instance];
    const self = vector.selfBindings.at(-1);
    if (type?.kind !== "declared" || type.facet !== "instance" || type.definition !== owner || type.extent !== null
      || self?.kind !== "bound" || self.owner !== owner || self.type !== instance
      || type.arguments.length !== vector.classBindings.length || vector.methodBindings.length !== 0) return false;
    for (let position = 0; position < type.arguments.length; position += 1) {
      const paid = room(1);
      if (paid !== null) return paid;
      const argument = vector.classBindings[position];
      if (argument?.kind !== "bound" || argument.type !== type.arguments[position]) return false;
    }
    return null;
  };
  let reached = target.receiver;
  for (let position = 0; position < target.inherited.length; position += 1) {
    const paid = room(1);
    if (paid !== null) return paid;
    const row = target.inherited[position];
    if (row === undefined || row.heritage.instance !== reached)
      return reject("The constructor's inherited placements must follow the original selected class.");
    const { heritage, bindings } = row;
    const read = room(1 + heritage.declaration.owner.length);
    if (read !== null) return read;
    const owner = checkedClass(heritage.declaration);
    const result = classInstance(reached, heritage.declaration.owner, bindings);
    if (result !== null && result !== false) return result;
    let matches = false;
    if (owner?.kind === "ClassDeclaration" || owner?.kind === "ClassExpression") {
      const clauses = owner.heritageClauses?.nodes ?? [];
      for (let index = 0; index < clauses.length; index += 1) {
        const header = room(1);
        if (header !== null) return header;
        const clause = clauses[index];
        if (clause?.id !== heritage.clause || clause.token !== "ExtendsKeyword" || clause.types.nodes.length !== 1) continue;
        const reached = room(1);
        if (reached !== null) return reached;
        const item = clause.types.nodes[0];
        if (item?.id !== heritage.operand || item.tsonic.role !== "heritage" || item.tsonic.type.kind !== "available") break;
        const paired = admit({ kind: "source-field-proof", work: 1, records: 6 });
        if (paired !== null) return paired;
        const image = verifyBoundReferenceImage(input, body.body, node.origin,
          { types: [item.tsonic.type.value], signatures: [] }, { types: [heritage.base], signatures: [] }, bindings, admit);
        if (image !== null && image !== false) return image;
        matches = image === null;
        break;
      }
    }
    if (!matches || result === false) return reject("Inherited construction must retain the exact authored extends clause and actual instance.");
    reached = heritage.base;
  }
  if (reached !== target.instance) return reject("The reached class instance must own the actual constructor placement.");
  const ready = room(1 + target.owner.owner.length);
  if (ready !== null) return ready;
  const constructor = checkedClass(target.owner);
  const owner = target.kind === "implicit" ? target.owner.owner
    : constructor?.kind === "Constructor" ? constructor.tsonic.parent : null;
  if (owner === null) return reject("The reached constructor must retain its checked lexical class.");
  const binds = classInstance(target.instance, owner, target.bindings);
  if (binds === false) return reject("The constructor binds the class and Self of its own actual instance.");
  if (binds !== null) return binds;
  let provided = 0;
  if (target.kind === "implicit") {
    if (arguments_.length !== 0 || actual.arguments.length !== 0)
      return reject("An implicit constructor has no invented argument transport.");
  } else {
    const signature = input.types.signatures[target.signature];
    if (signature?.kind !== "construct" || signature.result !== target.instance || signature.declaration !== target.owner.owner
      || signature.owner?.kind !== "item" || !sameItem(signature.owner.value, target.owner) || signature.typeParameters.length !== 0
      || target.endpoint.declaration !== target.owner.owner || target.endpoint.signature !== selection.originalSignature
      || constructor?.kind !== "Constructor")
      return reject("The actual constructor signature and formals belong to its reached lexical endpoint.");
    let ordinal = 0;
    let endpoint = false;
    for (let position = 0; position < constructor.tsonic.signatures.length; position += 1) {
      const paid = room(1);
      if (paid !== null) return paid;
      const actual = constructor.tsonic.signatures[position];
      if (actual?.role !== target.endpoint.role) continue;
      if (ordinal++ !== target.ordinal) continue;
      endpoint = actual.declaration === target.endpoint.declaration && actual.body === target.endpoint.body
        && actual.signature === target.endpoint.signature;
      break;
    }
    if (!endpoint) return reject("A written constructor retains its actual role-relative checked endpoint.");
    const transport = verifySelectedArgumentTransport(arguments_, target.parameters, null, node, signature, null, actual, sources,
      body, input, admit, emit);
    if (transport !== null) return transport;
    for (let position = 0; position < arguments_.length; position += 1) {
      const paid = room(1);
      if (paid !== null) return paid;
      const argument = arguments_[position];
      if (argument?.kind === "provided") {
        if (provided !== position) return reject("The written constructor keeps its actual provided prefix.");
        provided += 1;
      } else if (argument?.kind === "omitted" && argument.value.kind === "initializer") {
        const same = matchingBindings(argument.value.instance.bindings, { kind: "instantiated", bindings: target.bindings }, admit);
        if (same === false) return reject("A selected constructor default retains the actual target bindings.");
        if (same !== null) return same;
      }
    }
  }
  let next = 0;
  const checkStep = (owner: DefId, bodyId: BodyId, offered: BodyInstance, vector: BindingVector | null,
    required: number, root: HirNode, signature: SigId | null): Stop | false | null => {
    if (offered.body !== bodyId) return false;
    const bindings: ArtifactBindings = vector === null ? body.bindings : { kind: "instantiated", bindings: vector };
    const same = matchingBindings(offered.bindings, bindings, admit);
    if (same !== null) return same;
    if (body.bindings.kind === "parametric") return null;
    const request = admit({ kind: "artifact", instance: offered });
    if (request !== null) return request;
    const placed = input.bodyOf(offered);
    if (placed === null || placed.owner !== owner || placed.root.id !== root.id || placed.root.origin.module !== root.origin.module
      || signature !== null && placed.signature !== signature)
      return false;
    const actual: BodyInstance = { body: placed.body, bindings: placed.bindings };
    const identity = admit({ kind: "artifact", instance: actual });
    if (identity !== null) return identity;
    if (!sameInstance(offered, actual)) return false;
    const entry = admit({ kind: "artifact", instance: offered });
    if (entry !== null) return entry;
    const entries = input.requiredEntriesOf(offered);
    if (entries === null) return false;
    for (let position = 0; position < entries.length; position += 1) {
      const paid = room(1);
      if (paid !== null) return paid;
      if (entries[position] === required) return null;
    }
    return false;
  };
  const ordered = visitConstructionPlacements(decision, allocated ? null : receiver.declaration, {
    nodeOf: input.nodeOf,
    admit: room,
    field: (owner, node, id, root, vector) => {
      const paid = room(1);
      if (paid !== null) return paid;
      const step = steps[next++];
      return step?.kind === "initialize-field" && step.declaration.owner === owner && step.declaration.node === node
        ? checkStep(owner, id, step.initializer, vector, 0, root, null) : false;
    },
    constructorBody: (owner, id, root, vector) => {
      const paid = room(1);
      if (paid !== null) return paid;
      const step = steps[next++];
      return step?.kind === "invoke-constructor" && step.execution.provided === provided && target.kind === "declared"
        ? checkStep(owner, id, step.execution.instance, vector, provided, root, target.signature) : false;
    },
  });
  if (ordered === false || ordered === null && next !== steps.length)
    return reject("Construction placements must retain the exact checked field order, constructor body and offered entry.");
  return ordered;
}

function matchingBindings<Stop extends object>(left: ArtifactBindings, right: ArtifactBindings, admit: TirReadyReadAdmission<Stop>): Stop | false | null {
  if (left.kind !== right.kind) return false;
  if (left.kind === "parametric" || right.kind === "parametric") return null;
  const identity = admit({ kind: "bindings", bindings: left.bindings }) ?? admit({ kind: "bindings", bindings: right.bindings });
  return identity ?? (artifactBindingsKey(left) === artifactBindingsKey(right) ? null : false);
}
