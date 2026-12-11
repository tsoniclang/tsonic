import type { InvariantFailure } from "../diag/contract.js";
import type { DefId, ItemNodeRef, NodeRef, SigId, TyId } from "../ids/contract.js";
import { requirePresent } from "../diag/index.js";
import type { TirBody, TirReceiver } from "../ir-tir/contract.js";
import type { ArtifactBindings } from "../ir-types/contract.js";
import type { TypeReferenceRewrite } from "./canonical-types.js";
import type { ProjectionInventory } from "./program-values.js";
import type { InstantiationStop } from "./work.js";
import {
  drainProjectionInventory, inventoryFields, inventoryRecord, inventorySignature, inventoryType,
  prepareBindingsProjection, prepareEvidenceProjection, prepareProjectionRows,
} from "./program-values.js";

export interface AdmittedTirSyntax {
  readonly root: TirBody["root"];
  readonly params: TirBody["params"][number][];
}

export type ArtifactPlacement = { readonly kind: "structural" } | { readonly kind: "selected"; readonly signature: SigId };

export interface PreparedTirBody {
  readonly roots: AdmittedTirSyntax;
  readonly project: (rewrite: TypeReferenceRewrite, root: TirBody["root"], params: TirBody["params"], bindings: ArtifactBindings,
    placement: ArtifactPlacement) => TirBody;
}

const missingParameter: InvariantFailure = { owner: "ir-program", query: null, origin: null,
  message: "TIR must retain its actual dense formal inventory." };
const missingReceiver: InvariantFailure = { owner: "ir-program", query: null, origin: null,
  message: "TIR must retain its actual selected receiver owner." };

export function inventoryTirBody(scan: ProjectionInventory, value: TirBody):
  { readonly kind: "complete"; readonly value: PreparedTirBody } | InstantiationStop {
  const header = inventoryRecord(scan, 19);
  if (header !== null) return header;
  const params: AdmittedTirSyntax["params"] = [];
  scan.pending.push(() => {
    const original = value.params;
    const length = original.length;
    for (let index = 0; index < length; index += 1) {
      const stop = inventoryFields(scan, 1);
      if (stop !== null) return stop;
      params.push(requirePresent(original[index], missingParameter));
    }
    return null;
  });
  const locals = prepareProjectionRows(scan, value.locals, read => {
    const localHeader = inventoryRecord(scan, 7);
    if (localHeader !== null) return { kind: "refused", stop: localHeader };
    const local = read();
    const storage = local.storage;
    const stop = inventoryType(scan, storage);
    if (stop !== null) return { kind: "refused", stop };
    const { id, declaration, name, role, capturedFrom, mutable } = local;
    return { kind: "copied", value: rewrite => ({ id, declaration, name, role, capturedFrom, mutable, storage: rewrite.type(storage) }) };
  });
  const evidence = prepareProjectionRows(scan, value.evidence, read => prepareEvidenceProjection(scan, read));
  const lexical = prepareBindingsProjection(scan, value.lexicalBindings);
  if (lexical.kind === "refused") return lexical.stop;
  const signature = value.signature;
  const signatureStop = inventorySignature(scan, signature);
  if (signatureStop !== null) return signatureStop;
  const completion = value.completion;
  const completionStop = inventoryType(scan, completion);
  if (completionStop !== null) return completionStop;
  const yielded = value.yielded;
  const yieldedStop = inventoryType(scan, yielded);
  if (yieldedStop !== null) return yieldedStop;
  const sent = value.sent;
  const sentStop = inventoryType(scan, sent);
  if (sentStop !== null) return sentStop;
  let receiverRole: TirReceiver["role"] | null = null;
  let receiverStorage: TyId | null = null;
  let receiverDeclaration: ItemNodeRef | null = null;
  let receiverLiteral: NodeRef | null = null;
  let receiverMember: DefId | null = null;
  if ("receiver" in value) {
    const retained = inventoryRecord(scan, 4);
    if (retained !== null) return retained;
    const receiver = value.receiver;
    const { storage, role } = receiver;
    const receiverType = inventoryType(scan, storage);
    if (receiverType !== null) return receiverType;
    receiverRole = role;
    receiverStorage = storage;
    if (role === "object-method") {
      const room = inventoryFields(scan, 1);
      if (room !== null) return room;
      receiverLiteral = receiver.literal;
      receiverMember = receiver.member;
    } else {
      receiverDeclaration = receiver.declaration;
      if (role === "local-initializer") {
        const field = inventoryFields(scan, 1);
        if (field !== null) return field;
        receiverMember = receiver.member;
      }
    }
  }
  const stop = drainProjectionInventory(scan);
  if (stop !== null) return stop;
  const { root, body, owner, dependence, nestedBodies, captures, scopes, reachesEnd, asynchronous, generator } = value;
  return { kind: "complete", value: {
    roots: { root, params },
    project: (rewrite, root, params, bindings, placement) => ({
      root, params, bindings, body, owner, dependence, nestedBodies, captures, scopes, reachesEnd, asynchronous, generator,
      lexicalBindings: lexical.value(rewrite), signature: placement.kind === "selected" ? placement.signature : rewrite.signature(signature),
      completion: rewrite.type(completion),
      yielded: yielded === null ? null : rewrite.type(yielded), sent: sent === null ? null : rewrite.type(sent),
      ...(receiverRole === null || receiverStorage === null ? {} : receiverRole === "object-method" ?
        { receiver: { role: receiverRole, storage: rewrite.type(receiverStorage), literal: requirePresent(receiverLiteral ?? undefined, missingReceiver),
          member: requirePresent(receiverMember ?? undefined, missingReceiver) } } : receiverRole === "local-initializer" ?
        { receiver: { role: receiverRole, storage: rewrite.type(receiverStorage), declaration: requirePresent(receiverDeclaration ?? undefined, missingReceiver),
          member: requirePresent(receiverMember ?? undefined, missingReceiver) } } :
        { receiver: { role: receiverRole, storage: rewrite.type(receiverStorage), declaration: requirePresent(receiverDeclaration ?? undefined, missingReceiver) } }),
      locals: locals(rewrite), evidence: evidence(rewrite),
    }),
  } };
}
