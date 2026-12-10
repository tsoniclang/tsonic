import type { DataflowAccount, DataflowResult, DataflowStop } from "../dataflow/contract.js";
import { chargeResultEntries, chargeWork } from "../dataflow/index.js";
import type { ElaborationNoResult } from "../elaborate/contract.js";
import type { BodyId, DefId } from "../ids/contract.js";
import { checkedClassFieldPlacementOf } from "../ir-hir/index.js";
import type { TirBody, TirReadyReadAdmission } from "../ir-tir/contract.js";
import type { BodyInstance, TypeInterner } from "../ir-types/contract.js";
import { readSignature } from "../ir-types/index.js";
import { visitCallableEntries, type RequiredBody, type RequiredExecutions } from "./required-executions.js";

export function prepareClassDeclarationCode(classes: RequiredExecutions["openClasses"], parametric: Extract<BodyInstance["bindings"], { kind: "parametric" }>,
  types: TypeInterner, account: DataflowAccount, admit: TirReadyReadAdmission<DataflowStop>, requireBody: (instance: BodyInstance) => RequiredBody,
  invalid: (message: string) => never): DataflowResult<ReadonlyMap<TirBody, readonly number[]> | null> | ElaborationNoResult {
  let declarationEntries: Map<TirBody, number[]> | null = null;
  const retainDeclaration = (body: TirBody, entries: number[]): void => {
    (declarationEntries ??= new Map()).set(body, entries);
  };
  if (classes !== null) for (const klass of classes) {
    const header = chargeWork(account, 2);
    if (header !== null) return header;
    const members = klass.members.nodes;
    for (let position = 0; position < members.length; position++) {
      const paid = chargeWork(account, 1);
      if (paid !== null) return paid;
      const member = members[position];
      if (member === undefined) return invalid("A reached class has a dense member inventory.");
      let body: BodyId | null;
      let owner: DefId;
      if (member.kind === "PropertyDeclaration") {
        let stopped: DataflowStop | null = null;
        const placement = checkedClassFieldPlacementOf(member, () => (stopped = chargeWork(account, 1)) === null);
        if (stopped !== null) return stopped;
        if (placement !== "instance") continue;
        const fields = chargeWork(account, 2);
        if (fields !== null) return fields;
        const field = member.tsonic;
        body = field.initializer;
        if (body === null) continue;
        if (field.declaration.kind !== "definition" || field.parent !== klass.tsonic.definition)
          return invalid("An open field initializer belongs to its own checked instance field.");
        owner = field.declaration.definition;
      } else {
        if (member.kind !== "Constructor" && member.kind !== "MethodDeclaration" && member.kind !== "GetAccessor" && member.kind !== "SetAccessor") continue;
        body = member.tsonic.body;
        owner = member.tsonic.definition;
      }
      if (body === null) continue;
      const reserve = chargeWork(account, 1 + body.length) ?? chargeResultEntries(account, 1);
      if (reserve !== null) return reserve;
      const template = requireBody({ body, bindings: parametric });
      if (template.kind !== "ok") return template;
      if (template.value.classReceiver === undefined) continue;
      if (template.value.owner !== owner || template.value.classReceiver.declaration.owner !== klass.tsonic.definition)
        return invalid("An open member belongs to its actual checked class declaration.");
      const operands = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
      if (operands !== null) return operands;
      const instance: BodyInstance = { body, bindings: { kind: "instantiated", bindings: template.value.lexicalBindings } };
      const demand = admit({ kind: "artifact", instance });
      if (demand !== null) return demand;
      const selected = requireBody(instance);
      if (selected.kind !== "ok") return selected;
      const growth = chargeWork(account, 1) ?? chargeResultEntries(account, declarationEntries === null ? 3 : 2);
      if (growth !== null) return growth;
      const entries: number[] = [];
      const signature = readSignature(types, selected.value.signature);
      const stop = visitCallableEntries(signature, account, provided => {
        const hold = chargeResultEntries(account, 1);
        if (hold === null) entries.push(provided);
        return hold;
      });
      if (stop !== null) return stop;
      retainDeclaration(selected.value, entries);
      const full = entries[0];
      const shortest = entries.at(-1);
      if (full === undefined || shortest === undefined) return invalid("A declaration requires its actual admitted entries.");
      for (let index = shortest; index < full; index++) {
        const step = chargeWork(account, 2);
        if (step !== null) return step;
        const formal = signature.parameters[index];
        if (formal === undefined || !formal.acceptsOmission) return invalid("An omitted declaration formal must be omittable.");
        const initializer = formal.initializer;
        if (initializer === null) continue;
        const record = chargeResultEntries(account, 1);
        if (record !== null) return record;
        const child = { body: initializer, bindings: instance.bindings };
        const identity = admit({ kind: "artifact", instance: child });
        if (identity !== null) return identity;
        const ready = requireBody(child);
        if (ready.kind !== "ok") return ready;
        const keep = chargeWork(account, 2) ?? chargeResultEntries(account, 3);
        if (keep !== null) return keep;
        if (ready.value.owner !== formal.declaration || ready.value.params.length !== 0)
          return invalid("A declaration default requires the argumentless initializer of its actual formal.");
        retainDeclaration(ready.value, [0]);
      }
    }
  }
  return { kind: "complete", value: declarationEntries };
}
