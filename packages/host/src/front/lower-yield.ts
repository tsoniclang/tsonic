import { throwInvariant } from "../diag/index.js";
import type { DefId, NodeId, TyId } from "../ids/contract.js";
import type { CapturedFact, HirProtocolFact } from "../ir-hir/contract.js";
import { admitTypePublicationStep } from "../ir-types/index.js";
import { sameSource } from "./bindings.js";
import type { RawCallableAssociation, RawGeneratorChannelBinding, RawProtocolCapture, RawTypeArgument } from "./contract.js";
import type { ConversionResult, ConversionStop, TypeConversion } from "./type-conversion.js";
import { convertRawType } from "./type-conversion.js";

type Unavailable = Extract<CapturedFact<never>, { readonly kind: "unavailable" }>;
function incomplete(conversion: TypeConversion): Unavailable | ConversionStop {
  return admitTypePublicationStep(conversion.typeWork, 1, 2) ?? { kind: "unavailable", reason: "incomplete-association", causes: [] };
}

function invalid(): never {
  return throwInvariant({ owner: "front", query: null, origin: null,
    message: "A yield must retain its own occurrence, operand and enclosing generator signature." });
}

function channel(conversion: TypeConversion, read: () => RawGeneratorChannelBinding | null, arguments_: readonly RawTypeArgument[]):
  ConversionResult<TyId> | Unavailable {
  const admitted = admitTypePublicationStep(conversion.typeWork, 2);
  if (admitted !== null) return admitted;
  const binding = read();
  if (binding === null) return incomplete(conversion);
  const position = binding.directArgument;
  if (position === null) return incomplete(conversion);
  const formal = binding.resultParameter;
  const selected = arguments_[position];
  if (formal === null || selected === undefined || !sameSource(selected.parameter, formal)) return invalid();
  const argument = selected.argument;
  if (argument.kind === "unavailable") return argument;
  const converted = convertRawType(conversion, argument.value);
  return converted.kind === "complete" ? { kind: "complete", value: converted.value.type } : converted;
}

export function lowerDirectYield(conversion: TypeConversion, protocols: ReadonlyMap<NodeId, RawProtocolCapture> | null,
  associations: ReadonlyMap<NodeId, RawCallableAssociation>, definitions: ReadonlyMap<NodeId, DefId>, owner: DefId,
  node: NodeId, subject: NodeId | null): ConversionResult<CapturedFact<HirProtocolFact>> {
  const admitted = admitTypePublicationStep(conversion.typeWork, 2);
  if (admitted !== null) return admitted;
  const captured = protocols?.get(node)?.fact;
  if (captured?.kind === "unavailable") return { kind: "complete", value: captured };
  const site = captured?.value;
  if (site?.kind !== "yield") return invalid();
  const occurrence = admitTypePublicationStep(conversion.typeWork, 5);
  if (occurrence !== null) return occurrence;
  const module = conversion.raw.module;
  if (site.form !== "value" || !sameSource(site.occurrence, { module, node })
    || (subject === null ? site.operand !== null : !sameSource(site.operand, { module, node: subject }))) return invalid();
  const generator = site.generator;
  if (generator.module !== module || definitions.get(generator.node) !== owner) return invalid();
  const mechanism = site.mechanism;
  if (mechanism.kind === "unavailable") return { kind: "complete", value: mechanism };
  if (mechanism.value !== null) return invalid();
  const lookup = admitTypePublicationStep(conversion.typeWork, 3);
  if (lookup !== null) return lookup;
  const source = protocols?.get(generator.node)?.fact;
  if (source?.kind === "unavailable") return { kind: "complete", value: source };
  const header = source?.value;
  if (header?.kind !== "generator" || !sameSource(header.declaration, generator)) return invalid();
  const advertised = associations.get(generator.node)?.advertised;
  const signatureId = header.signature;
  if (advertised?.length !== 1 || advertised[0] !== signatureId) return invalid();
  const resultRead = admitTypePublicationStep(conversion.typeWork, 4);
  if (resultRead !== null) return resultRead;
  const signature = conversion.raw.types.signatures[signatureId];
  if (signature === undefined || !sameSource(signature.declaration, generator)) return invalid();
  const result = signature.result;
  if (result.kind === "unavailable") return { kind: "complete", value: result };
  const form = conversion.raw.types.types[result.value]?.form;
  if (form === undefined) return invalid();
  if (form.kind === "unavailable") return { kind: "complete", value: form };
  const declaration = header.resultDeclaration;
  if (form.value.kind !== "declared" || declaration === null) {
    const missing = incomplete(conversion);
    return missing.kind === "unavailable" ? { kind: "complete", value: missing } : missing;
  }
  if (!sameSource(form.value.declaration, declaration)) return invalid();
  const inputs = form.value.arguments;
  const yielded = channel(conversion, () => header.yieldTypeBinding, inputs);
  if (yielded.kind !== "complete") return yielded.kind === "unavailable" ? { kind: "complete", value: yielded } : yielded;
  const sent = channel(conversion, () => header.nextTypeBinding, inputs);
  if (sent.kind !== "complete") return sent.kind === "unavailable" ? { kind: "complete", value: sent } : sent;
  const completion = channel(conversion, () => header.returnTypeBinding, inputs);
  if (completion.kind !== "complete") return completion.kind === "unavailable" ? { kind: "complete", value: completion } : completion;
  const retained = admitTypePublicationStep(conversion.typeWork, 1, 2);
  return retained ?? { kind: "complete", value: { kind: "available", value: {
    kind: "yield", subject, yielded: yielded.value, sent: sent.value, completion: completion.value } } };
}
