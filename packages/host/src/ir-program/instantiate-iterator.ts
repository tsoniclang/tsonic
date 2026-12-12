import type { HirIteratorRead, HirIteratorResultArm } from "../ir-hir/contract.js";
import type { IteratorCallDecision, IteratorDecision, IteratorReadDecision } from "../ir-infer/contract.js";
import type { TypedIteration } from "../ir-tir/contract.js";
import { holdPhase, paidPhase, prepareConversion, prepareMember, typePhase, withOptionalPlan, withPlan } from "./instantiate-phase.js";
import type { PreparedPhase } from "./instantiate-phase.js";
import { deferProjection, inventoryFields, inventorySignature, prepareBindingsProjection, prepareEndpoint, prepareProjectionRows } from "./program-values.js";
import type { ProjectionInventory } from "./program-values.js";

type SelectedIteration = Extract<TypedIteration, { readonly role: "iterator" }>;

export function prepareIteratorCall(scan: ProjectionInventory, read: () => IteratorCallDecision): PreparedPhase<IteratorCallDecision> {
  return paidPhase(scan, 3, () => {
    const call = read();
    return withPlan(prepareEndpoint(scan, () => call.endpoint, "image"), endpoint => {
      const signature = call.signature;
      const paid = inventorySignature(scan, signature);
      if (paid !== null) return { kind: "refused", stop: paid };
      return withPlan(prepareBindingsProjection(scan, call.bindings), bindings =>
        ({ kind: "copied", value: image => ({ endpoint: endpoint(image), signature: image.signature(signature), bindings: bindings(image) }) }));
    });
  });
}

function prepareCalls(scan: ProjectionInventory, read: () => IteratorDecision): PreparedPhase<IteratorDecision> {
  return paidPhase(scan, 5, () => {
    const calls = read();
    return withPlan(typePhase(scan, calls.receiver), receiver => {
      const close = deferProjection(scan, () => {
        const current = calls.close;
        if (current === null) return holdPhase(null);
        return paidPhase(scan, 2, () => {
          const optional = current.optional;
          return withPlan(prepareIteratorCall(scan, () => current.call), call =>
            ({ kind: "copied", value: image => ({ optional, call: call(image) }) }));
        });
      });
      const reads = deferProjection(scan, () => {
        const paid = inventoryFields(scan, 1);
        if (paid !== null) return { kind: "refused", stop: paid };
        return { kind: "copied", value: prepareProjectionRows(scan, calls.reads, read => paidPhase<IteratorReadDecision>(scan, 4, () => {
          const selection = read();
          const { arm, member } = selection;
          if (selection.kind === "declared-property") return holdPhase(selection);
          return selection.kind === "getter"
            ? withPlan(prepareIteratorCall(scan, () => selection.getter), (application): PreparedPhase<IteratorReadDecision> =>
              ({ kind: "copied", value: image => ({ kind: "getter", arm, member, getter: application(image) }) }))
            : paidPhase(scan, 3, () => withPlan(prepareMember(scan, selection.field.decision), (field): PreparedPhase<IteratorReadDecision> =>
              ({ kind: "copied", value: image => ({ kind: "field", arm, member, field: { decision: field(image), getter: null, setter: null } }) })));
        })) };
      });
      const next = deferProjection(scan, () => prepareIteratorCall(scan, () => calls.next));
      const acquire = deferProjection(scan, () => prepareIteratorCall(scan, () => calls.acquire));
      return { kind: "copied", value: image => ({ receiver: receiver(image), acquire: acquire(image), next: next(image), reads: reads(image), close: close(image) }) };
    });
  });
}

function prepareIteratorRead(scan: ProjectionInventory, read: () => HirIteratorRead): PreparedPhase<HirIteratorRead> {
  return paidPhase(scan, 2, () => {
    const value = read();
    const declaration = value.declaration;
    return withPlan(typePhase(scan, value.type), type =>
      ({ kind: "copied", value: image => ({ declaration, type: type(image) }) }));
  });
}

function prepareDone(scan: ProjectionInventory, read: () => HirIteratorResultArm["done"]): PreparedPhase<HirIteratorResultArm["done"]> {
  const arm = inventoryFields(scan, 1);
  if (arm !== null) return { kind: "refused", stop: arm };
  const done = read();
  if (done.kind === "absent") return holdPhase(done);
  return paidPhase(scan, 2, () => withPlan(prepareIteratorRead(scan, () => done.member), member => {
    const optional = done.optional;
    return { kind: "copied", value: image => ({ kind: "read", member: member(image), optional }) };
  }));
}

function prepareResult(scan: ProjectionInventory, read: () => HirIteratorResultArm): PreparedPhase<HirIteratorResultArm> {
  return paidPhase(scan, 4, () => {
    const arm = read();
    return withPlan(typePhase(scan, arm.type), type => withPlan(prepareDone(scan, () => arm.done), done => {
      const mayComplete = arm.mayComplete;
      return withPlan(withOptionalPlan(arm.value, row => prepareIteratorRead(scan, () => row)), value =>
        ({ kind: "copied", value: image => ({ type: type(image), done: done(image), mayComplete, value: value(image) }) }));
    }));
  });
}

export function prepareSelectedIteration(scan: ProjectionInventory, value: SelectedIteration, at: string): PreparedPhase<SelectedIteration> {
  return paidPhase(scan, 4, () => {
    const conversion = deferProjection(scan, () => prepareConversion(scan, value.conversion, at + ".conversion"));
    const storage = deferProjection(scan, () => typePhase(scan, value.storage));
    const results = deferProjection(scan, () => {
      const paid = inventoryFields(scan, 1);
      if (paid !== null) return { kind: "refused", stop: paid };
      return { kind: "copied", value: prepareProjectionRows(scan, value.results, read => prepareResult(scan, read)) };
    });
    const calls = deferProjection(scan, () => prepareCalls(scan, () => value.calls));
    return { kind: "copied", value: image => ({ role: "iterator", calls: calls(image), results: results(image),
      storage: storage(image), conversion: conversion(image) }) };
  });
}
