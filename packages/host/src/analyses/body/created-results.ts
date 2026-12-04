import type { DataflowResult, DataflowStop } from "../../dataflow/contract.js";
import { chargeResultEntries, chargeWork } from "../../dataflow/index.js";
import type { BlockId, BodyId, BoundProducerId, DefId, PlaceId } from "../../ids/contract.js";
import { decodeBodyId } from "../../ids/index.js";
import type { AppliedProducerValue, Producer, Summary } from "../../ir-facts/contract.js";
import type { MirTerminator } from "../../ir-mir/contract.js";
import type { BodyRoundDeps } from "./contract.js";
import { bodyFrontier } from "./places.js";

type Call = Extract<MirTerminator, { readonly kind: "call" }>;
type Completion = Extract<Producer, { readonly kind: "call-completion" }>["exit"];

export interface ProjectedBinding {
  readonly producer: BoundProducerId;
  readonly projected: ReadonlyMap<number, number> | null;
}

export interface ProjectedReceiverCall extends ProjectedBinding {
  readonly summary: Summary;
  readonly receiver: PlaceId;
}

interface CreatedCompletionSource<Exit extends Completion> {
  readonly exit: Exit;
  readonly summary: Summary;
  readonly origins: ReadonlySet<BoundProducerId>;
  readonly declaration: DefId;
  readonly presentCreated: boolean;
}

export interface CreatedCompletion<Exit extends Completion> extends CreatedCompletionSource<Exit> {
  readonly producer: BoundProducerId;
  readonly retainsCells: boolean;
  projected: Map<number, number> | null;
}

export type CreatedReturn = CreatedCompletion<"return">;

export type CreatedReturns = ReadonlyMap<BlockId, CreatedReturn>;

export function isCreatedProducer(summary: Summary, producer: Producer | undefined): boolean {
  return summary.key.kind === "body" && isCreatedAt(summary.key.execution.instance.body, producer);
}

export function isCreatedAt(body: BodyId, producer: Producer | undefined): boolean {
  if (producer?.path !== null) return false;
  if (producer.kind === "allocation") return producer.at.kind === "node"
    && producer.at.node.kind === "body" && producer.at.node.value.body === body;
  return producer.kind === "call-completion" && producer.callee.kind === "direct" && producer.at.body === body;
}

export function createdCompletionSource<Exit extends Completion>(deps: BodyRoundDeps, call: Call, summary: Summary,
  exit: Exit): DataflowResult<CreatedCompletionSource<Exit> | null> {
  const { account } = deps;
  const setup = chargeWork(account, 1);
  if (setup !== null) return setup;
  if (!(exit === "return" ? summary.returns : summary.unwinds) || summary.key.kind !== "body")
    return { kind: "complete", value: null };
  const selected = exit === "return" ? summary.result : summary.thrown;
  const result = summary.arena.origins[selected];
  if (result?.id !== selected) return bodyFrontier("A selected reference call retains its actual finite completion.");
  const alternatives = result.producers;
  let created: Set<BoundProducerId> | null = null;
  for (let index = 0; index < alternatives.length; index += 1) {
    const work = chargeWork(account, 2);
    if (work !== null) return work;
    const identity = alternatives[index];
    const bound = identity === undefined ? undefined : summary.arena.boundProducers[identity];
    if (identity === undefined || bound === undefined || bound.id !== identity)
      return bodyFrontier("A reference completion retains its actual qualified producer alternatives.");
    if (!isCreatedProducer(summary, summary.arena.producers[bound.producer])) continue;
    const retained = chargeResultEntries(account, created === null ? 2 : 1);
    if (retained !== null) return retained;
    created ??= new Set();
    created.add(identity);
  }
  if (created === null) return { kind: "complete", value: null };
  const qualified = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
  if (qualified !== null) return qualified;
  const presentCreated = created.size === alternatives.length && result.kind === "complete" && !result.includesAbsence;
  if (call.callee.kind === "direct" || call.callee.kind === "indirect") return { kind: "complete", value: {
    exit, summary, origins: created, declaration: call.callee.resolution.decision.api.declaration, presentCreated } };
  const body = call.callee.kind === "body" ? call.callee.instance.body : call.callee.kind === "construction"
    ? call.callee.execution.instance.body : summary.key.execution.instance.body;
  const read = chargeWork(account, body.length);
  if (read !== null) return read;
  const owner = decodeBodyId(body);
  if (owner.kind !== "decoded") return bodyFrontier("A selected placed initializer has its actual body owner.");
  return { kind: "complete", value: { exit, summary, origins: created, declaration: owner.value.owner, presentCreated } };
}

export function admitCreatedCompletion(deps: BodyRoundDeps, proof: CreatedCompletionSource<Completion>, exit: Completion,
  summary: Summary, value: AppliedProducerValue,
  at: AppliedProducerValue["at"], context: AppliedProducerValue["context"]): DataflowStop | boolean {
  const work = chargeWork(deps.account, 1);
  if (work !== null) return work;
  const owner = value.producer.owner;
  return proof.exit === exit && proof.summary === summary && value.at === at && value.context === context && owner.kind === "summary"
    && owner.key === summary.key && proof.origins.has(value.producer.producer);
}
