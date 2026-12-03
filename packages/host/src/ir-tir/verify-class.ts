import type { BodyId, DefId, TyId } from "../ids/contract.js";
import type { CheckedPhase, ClassDeclaration, ClassElement, HirBody, HirNode, ParameterDeclaration, PropertyName } from "../ir-hir/contract.js";
import { checkedClassFieldPlacementOf, checkedClassReceiverOwnerOf, checkedParameterPropertyPlacementOf } from "../ir-hir/index.js";
import type { ArtifactBindings, BodyInstance } from "../ir-types/contract.js";
import { sameInstance } from "../ir-types/index.js";
import type { TirBody, TirFormal, TirNode, TirReadyReadAdmission, TirSemanticVerifierInput, TypedPhase } from "./contract.js";
import type { TirOccurrenceEmit } from "./verify-occurrences.js";
import { typedValueOf } from "./verify-occurrences.js";

export function verifyClassReceiver<Stop extends object>(input: TirSemanticVerifierInput, body: TirBody, original: HirBody | undefined,
  headers: readonly (ParameterDeclaration<CheckedPhase> | null)[],
  admit: TirReadyReadAdmission<Stop>, emit: TirOccurrenceEmit): Stop | null {
  const receiver = body.classReceiver;
  if (receiver === undefined && body.lexicalBindings.selfBindings.length === 0) return null;
  const header = admit({ kind: "row" });
  if (header !== null) return header;
  const signature = input.types.signatures[body.signature];
  if (signature?.kind === "construct") {
    const completion = input.types.terms[body.completion];
    if (completion?.kind !== "intrinsic" || completion.intrinsic !== "void")
      emit("type-closed", body.root, "a constructor body completes with void, not the instance of its construct signature");
  }
  const report = (): null => {
    emit("occurrence-role", body.root, "a physical class receiver must retain its actual lexical class body and storage");
    return null;
  };
  if (original === undefined) return report();
  let stopped: Stop | null = null;
  const itemOf = (definition: DefId) => {
    const at = input.declarationSourceOf(definition);
    return at?.kind === "item" && at.value.owner === definition ? input.nodeOf(at) : null;
  };
  const actual = checkedClassReceiverOwnerOf(original, itemOf,
    work => (stopped = admit({ kind: "source-field-proof", work, records: 0 })) === null);
  if (actual === null) return stopped;
  if (actual === false) return receiver === undefined ? null : report();
  const owner = actual.tsonic.definition;
  if (receiver === undefined || receiver.declaration.owner !== owner || receiver.declaration.node !== actual.id
    || signature?.receiver !== null) return report();
  if (signature.kind === "construct") for (let position = 0; position < body.params.length; position += 1) {
    const entered = admit({ kind: "row" });
    if (entered !== null) return entered;
    const formal = body.params[position];
    const source = headers[position];
    const property = actual.kind === "ClassDeclaration" && formal !== undefined && source != null
      ? checkedParameterPropertyPlacementOf(source, owner, actual, formal.tsonic.declaration, {
        itemOf, bodyOf: key => key === original.body ? original : null, nodeOf: input.nodeOf,
        admit: (work, records) => (stopped = admit({ kind: "source-field-proof", work, records })) === null,
      }) : null;
    if (stopped !== null) return stopped;
    if (formal !== undefined && formal.tsonic.receiverField !== (property ?? undefined))
      emit("parameter-order", formal, "a receiver field requires its actual constructor parameter property");
  }
  if (body.bindings.kind === "parametric") {
    const storage = input.types.terms[receiver.storage];
    return storage?.kind === "self" && storage.owner === owner ? null : report();
  }
  const storage = input.types.terms[receiver.storage];
  const classBindings = body.bindings.bindings.classBindings;
  if (storage?.kind !== "declared" || storage.definition !== owner || storage.facet !== "instance" || storage.extent !== null
    || storage.arguments.length !== actual.tsonic.parameters.length || storage.arguments.length !== classBindings.length) return report();
  for (let position = 0; position < classBindings.length; position += 1) {
    const read = admit({ kind: "row" });
    if (read !== null) return read;
    const binding = classBindings[position];
    if (binding?.kind !== "bound" || binding.parameter !== actual.tsonic.parameters[position]?.declaration
      || binding.type !== storage.arguments[position]) return report();
  }
  const selfBindings = body.bindings.bindings.selfBindings;
  for (let position = 0; position < selfBindings.length; position += 1) {
    const read = admit({ kind: "row" });
    if (read !== null) return read;
    const binding = selfBindings[position];
    if (binding?.owner === owner && binding.kind === "bound")
      return binding.type === receiver.storage ? null : report();
  }
  return report();
}

export function verifyClassDeclaration<Stop extends object>(input: TirSemanticVerifierInput, node: ClassDeclaration<TypedPhase>,
  original: HirNode | undefined, bindings: ArtifactBindings, admit: TirReadyReadAdmission<Stop>, emit: TirOccurrenceEmit): Stop | null {
  const entered = admit({ kind: "row" });
  if (entered !== null) return entered;
  if (original?.kind !== "ClassDeclaration" || node.tsonic.definition !== original.tsonic.definition) {
    emit("module-node-identity", node, "a typed class retains its actual checked declaration");
    return null;
  }
  const owner = admit({ kind: "source-declaration", definition: original.tsonic.definition });
  if (owner !== null) return owner;
  const nominal = input.nominalOf(original.tsonic.definition);
  const type = input.types.terms[node.tsonic.type];
  if (nominal?.kind !== "declared" || !nominal.facets.includes("instance") || !nominal.facets.includes("value") ||
    type?.kind !== "declared" || type.definition !== original.tsonic.definition || type.facet !== "instance" || type.extent !== null
    || type.arguments.length !== original.tsonic.parameters.length)
    emit("type-closed", node, "a class retains the actual checked nominal instance");
  else for (let position = 0; position < type.arguments.length; position += 1) {
    const row = admit({ kind: "row" });
    if (row !== null) return row;
    const reference = type.arguments[position];
    const argument = reference === undefined ? undefined : input.types.terms[reference];
    if (argument?.kind !== "param" || argument.parameter !== original.tsonic.parameters[position]?.declaration)
      emit("type-closed", node, "a class retains the actual ordered rigid parameters of its instance");
  }
  const clauses = node.heritageClauses?.nodes ?? [];
  const originalClauses = original.heritageClauses?.nodes ?? [];
  let heritagePosition = 0;
  if (clauses.length !== originalClauses.length) emit("type-closed", node, "a class retains its actual checked heritage clauses");
  for (let position = 0; position < originalClauses.length; position += 1) {
    const row = admit({ kind: "row" });
    if (row !== null) return row;
    const clause = clauses[position];
    const checked = originalClauses[position];
    if (checked === undefined || clause === undefined || checked.id !== clause.id || checked.token !== clause.token
      || clause.types.nodes.length !== checked.types.nodes.length || clause.tsonic.types.length !== checked.types.nodes.length) {
      emit("type-closed", node, "a class must retain the actual ordered checked heritage operands");
      continue;
    }
    for (let index = 0; index < checked.types.nodes.length; index += 1) {
      const operandRead = admit({ kind: "row" });
      if (operandRead !== null) return operandRead;
      const actual = checked.types.nodes[index];
      const operand = clause.types.nodes[index];
      const selected = node.tsonic.heritage[heritagePosition++];
      if (actual === undefined || operand === undefined || operand.id !== actual.id || operand.tsonic.role !== "heritage"
        || actual.tsonic.role !== "heritage" || actual.tsonic.type.kind !== "available" || operand.tsonic.type !== actual.tsonic.type.value
        || operand.tsonic.type !== clause.tsonic.types[index] || selected !== operand.tsonic.type)
        emit("type-closed", node, "a class must retain each actual checked heritage type");
    }
  }
  if (node.tsonic.heritage.length !== heritagePosition)
    emit("type-closed", node, "a class cannot substitute a different heritage inventory");
  const members = node.members.nodes;
  const source = original.members.nodes;
  if (members.length !== source.length)
    emit("authored-node-ids-preserved", node, "a class retains all actual authored member slots");
  const verifyKey = (name: PropertyName<TypedPhase>, checked: PropertyName<CheckedPhase>, executable: boolean): Stop | null => {
    if (checked.kind !== "ComputedPropertyName" && name.kind !== "ComputedPropertyName") return null;
    const paid = admit({ kind: "source-field-proof", work: 5, records: 0 });
    if (paid !== null) return paid;
    const reject = (): null => {
      emit("occurrence-role", name, "a class must retain its actual computed name and executable key expression");
      return null;
    };
    if (checked.kind !== "ComputedPropertyName" || name.kind !== "ComputedPropertyName" || name.id !== checked.id
      || name.expression.id !== checked.expression.id || name.expression.parent !== name.id) return reject();
    if (!executable) return name.tsonic.kind === "declaration" ? null : reject();
    const source = checked.tsonic.key;
    if (source.kind !== "available") return reject();
    if (!checked.tsonic.directGlobalSymbol) return name.tsonic.kind === "computed"
      && typedValueOf(name.expression)?.convertedType === name.tsonic.type ? null : reject();
    const read = admit({ kind: "source-field-proof", work: 8, records: 0 });
    if (read !== null) return read;
    const actual = name.expression.kind === "PropertyAccessExpression" ? name.expression.tsonic : null;
    const original = checked.expression.kind === "PropertyAccessExpression" ? checked.expression.tsonic : null;
    const selected = name.tsonic.kind === "constant" ? name.tsonic.key : null;
    if (source.value.kind !== "symbol" || selected?.kind !== "symbol" || actual?.role !== "intrinsic-symbol"
      || original?.role !== "value" || original.value.views.read.kind !== "available"
      || original.value.views.read.value !== actual.type || actual.type !== actual.convertedType
      || actual.conversion.kind !== "identity" || actual.narrowing !== null || actual.evidenceIndex !== null
      || actual.demand.kind !== "always") return reject();
    const term = input.types.terms[actual.type];
    if (term?.kind !== "literal" || term.value.kind !== "unique-symbol") return reject();
    const identity = admit({ kind: "source-field-proof",
      work: source.value.declaration.length + selected.declaration.length + term.value.declaration.length, records: 0 });
    if (identity !== null) return identity;
    return selected.declaration === source.value.declaration && term.value.declaration === source.value.declaration ? null : reject();
  };
  const placement = (member: ClassElement<TypedPhase>, id: BodyId, definition: DefId, root: TirNode, completion: TyId | null): Stop | null => {
    const instance: BodyInstance = { body: id, bindings };
    const lookup = admit({ kind: "artifact", instance });
    if (lookup !== null) return lookup;
    const selected = input.bodyOf(instance);
    if (selected !== null) {
      const selectedInstance = { body: selected.body, bindings: selected.bindings };
      const identity = admit({ kind: "artifact", instance: selectedInstance });
      if (identity !== null) return identity;
      const signature = input.types.signatures[selected.signature];
      const result = input.types.terms[selected.completion];
      if (selected.root === root && selected.owner === definition && sameInstance(selectedInstance, instance)
        && selected.params.length === 0 && signature?.receiver === null && signature.declaration === null
        && signature.owner?.kind === "body" && signature.owner.value.body === id && signature.owner.value.node === root.id
        && signature.parameters.length === 0 && signature.result === selected.completion
        && (completion === null ? result?.kind === "intrinsic" && result.intrinsic === "void" : completion === selected.completion)) return null;
    }
    emit("nested-template-identity", member, "a class action retains its actual placed execution and normal completion");
    return null;
  };
  const template = (member: ClassElement<TypedPhase>, body: BodyId, owner: DefId, root: TirNode,
    result: { readonly kind: "initializer"; readonly type: TyId } | { readonly kind: "callable"; readonly formals: readonly TirFormal[] },
  ): Stop | null => {
    const instance: BodyInstance = { body, bindings: { kind: "parametric" } };
    const read = admit({ kind: "artifact", instance });
    if (read !== null) return read;
    const ready = input.bodyOf(instance);
    const reject = () => {
      emit("nested-template-identity", member, "a class member retains its actual parametric declaration template");
      return null;
    };
    if (ready?.body !== body || ready.bindings.kind !== "parametric" || ready.owner !== owner || ready.root !== root) return reject();
    if (result.kind === "initializer") return ready.params.length === 0 && ready.completion === result.type ? null : reject();
    if (member.kind === "Constructor") {
      const signatureRead = admit({ kind: "row" });
      if (signatureRead !== null) return signatureRead;
      const signature = input.types.signatures[ready.signature];
      if (signature?.kind !== "construct" || signature.declaration !== owner || signature.owner?.kind !== "item"
        || signature.owner.value.owner !== owner || signature.owner.value.node !== member.id
        || signature.typeParameters.length !== original.tsonic.parameters.length) return reject();
      for (let position = 0; position < original.tsonic.parameters.length; position += 1) {
        const read = admit({ kind: "row" });
        if (read !== null) return read;
        const authored = original.tsonic.parameters[position];
        if (authored === undefined || signature.typeParameters[position]?.declaration !== authored.declaration) return reject();
      }
    }
    if (ready.params.length !== result.formals.length) return reject();
    for (let position = 0; position < result.formals.length; position += 1) {
      const row = admit({ kind: "row" });
      if (row !== null) return row;
      const formal = result.formals[position];
      if (formal === undefined || ready.params[position] !== formal) return reject();
    }
    return null;
  };
  for (let position = 0; position < source.length; position += 1) {
    const row = admit({ kind: "row" });
    if (row !== null) return row;
    const member = members[position];
    const actual = source[position];
    if (member === undefined || actual === undefined || member.id !== actual.id || member.kind !== actual.kind) {
      emit("authored-node-ids-preserved", node, "class action order must be the original member order");
      continue;
    }
    if (member.kind === "PropertyDeclaration" && actual.kind === "PropertyDeclaration") {
      let stopped: Stop | null = null;
      const selected = checkedClassFieldPlacementOf(actual, () => (stopped = admit({ kind: "row" })) === null);
      if (stopped !== null) return stopped;
      const name = verifyKey(member.name, actual.name, selected !== "nonexecuting");
      if (name !== null) return name;
      const phase = member.tsonic;
      const from = actual.tsonic;
      if (phase.placement !== selected || from.parent !== original.tsonic.definition || from.declaration.kind !== "definition"
        || from.declaration.definition !== phase.definition || phase.initializer !== from.initializer
        || from.declaredType.kind !== "available" || from.declaredType.value !== null && phase.storage !== from.declaredType.value
        || (member.initializer === null) !== (actual.initializer === null))
        emit("static-reference-exact", member, "class field retains its actual declaration, storage and initialization role");
      if (selected === "static" && from.declaration.kind === "definition") {
        const declaration = { owner: from.declaration.definition, node: actual.id };
        const ready = admit({ kind: "static-item", declaration });
        if (ready !== null) return ready;
        if (input.staticStorageOf(declaration) !== phase.storage)
          emit("static-reference-exact", member, "class field storage must agree with the independent declaration");
        if (from.initializer !== null && member.initializer !== null) {
          const stop = placement(member, from.initializer, declaration.owner, member.initializer, phase.storage);
          if (stop !== null) return stop;
        }
      } else if (selected === "instance" && from.declaration.kind === "definition"
        && from.initializer !== null && member.initializer !== null) {
        const stop = template(member, from.initializer, from.declaration.definition, member.initializer,
          { kind: "initializer", type: phase.storage });
        if (stop !== null) return stop;
      }
    } else if (member.kind === "ClassStaticBlockDeclaration" && actual.kind === "ClassStaticBlockDeclaration") {
      if (member.tsonic.template.body !== actual.tsonic.body)
        emit("nested-template-identity", member, "a static block cannot select a different placement");
      const stop = placement(member, actual.tsonic.body, actual.tsonic.definition, member.body, null);
      if (stop !== null) return stop;
    } else if ((member.kind === "Constructor" || member.kind === "MethodDeclaration" || member.kind === "GetAccessor" || member.kind === "SetAccessor")
      && (actual.kind === "Constructor" || actual.kind === "MethodDeclaration" || actual.kind === "GetAccessor" || actual.kind === "SetAccessor")) {
      const originalBody = actual.tsonic.body;
      const offered = member.tsonic.template;
      if (member.kind !== "Constructor" && actual.kind !== "Constructor") {
        const name = verifyKey(member.name, actual.name, originalBody !== null);
        if (name !== null) return name;
      }
      if (member.tsonic.definition !== actual.tsonic.definition || (member.body === null) !== (actual.body === null)
        || (offered?.body ?? null) !== originalBody)
        emit("nested-template-identity", member, "a class callable retains its actual checked member and body slot");
      if (originalBody !== null && member.body !== null) {
        const stop = template(member, originalBody, actual.tsonic.definition, member.body,
          { kind: "callable", formals: member.parameters.nodes });
        if (stop !== null) return stop;
      }
    }
  }
  return null;
}
