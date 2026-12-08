import type { Expression, NodeHeader } from "../ir-hir/contract.js";
import type { OperationDecision } from "../ir-infer/contract.js";
import type { MirOperand, MirUnwind } from "../ir-mir/contract.js";
import type { TypedPhase } from "../ir-tir/contract.js";
import { tupleArrayElementOperation } from "../ir-tir/index.js";
import { unwindToHandler } from "./bindings.js";
import type { Evaluated, Lowering, NativeArrayWork } from "./model.js";
import { callerDefect, failure, siteOf } from "./model.js";
import { held, popOperand, pushOperand, readPlace, saveBeforeControl, temporary, tupleElementPlace } from "./operands.js";
import { arrayRange, emitStatement, enterBlock, newBlock, newLocal, placeOfLocal, terminate } from "./state.js";

export function beginNativeArray(lowering: Lowering, node: NodeHeader, decision: OperationDecision,
  length: number, argumentAt: (position: number) => Expression<TypedPhase> | undefined, firstAvailable: boolean): boolean {
  const { operation, execution, operands, result } = decision;
  if (operation.kind !== "exact-array-construction" || execution.kind !== "array-initialization"
    || operands.length !== operation.parts.length
    || lowering.typeOf(result).kind !== "array") return callerDefect("an array requires its actual staged construction", node.origin);
  let range = -1;
  for (let index = 0; index < operation.parts.length; index += 1) {
    const part = operation.parts[index];
    if (part === undefined) return callerDefect("a staged array requires its complete plan", node.origin);
    if (part.kind === "spread") {
      if (range !== -1) return callerDefect("a staged exact-length plan cannot have two ranges", node.origin);
      range = index;
    }
  }
  const pending: NativeArrayWork = { kind: "native-array", node, argumentAt, limit: length, operation, operands, result, range, position: 0,
    argument: 0, afterOperand: firstAvailable, prefix: range === -1 ? null : [], started: null };
  const started = range === -1 ? startArray(lowering, pending, null) : null;
  if (range === -1 && started === null) return false;
  lowering.work.push({ ...pending, started });
  return true;
}

function startArray(lowering: Lowering, work: NativeArrayWork, range: MirOperand | null): NativeArrayWork["started"] {
  const { state, body } = lowering;
  const { node, operation } = work;
  const site = siteOf(body, node);
  if (!saveBeforeControl(lowering, false, true)) return null;
  const start = state.current?.id;
  if (start === undefined) return callerDefect("array construction has no open start block", node.origin);
  const local = newLocal(state, work.result, { kind: "temporary" }, "local", null, site.origin);
  if (local === null) return null;
  const place = placeOfLocal(state, local);
  if (place === null) return null;
  const next = newBlock(state, site);
  if (next === null) return null;
  const abort: MirUnwind = { kind: "abort" };
  const unwind = operation.extentFailure === "unwind" || operation.allocationFailure === "unwind"
    ? unwindToHandler(lowering, node) : abort;
  if (unwind === null) return null;
  const stagedRange = range === null ? null : arrayRange(state, range, work.range);
  if (range !== null && stagedRange === null) return null;
  terminate(state, { ...site, kind: "array-start", place, fixedCount: operation.parts.length - (stagedRange === null ? 0 : 1), range: stagedRange, next,
    extentFailure: operation.extentFailure === "abort" ? abort : unwind,
    allocationFailure: operation.allocationFailure === "abort" ? abort : unwind });
  enterBlock(state, next);
  return { start, place };
}

export function nativeArray(lowering: Lowering, work: NativeArrayWork): boolean {
  const { node, argument } = work;
  const { state, body } = lowering;
  let position = work.position;
  if (argument === work.limit) {
    const stage = work.started;
    if (stage === null || position !== work.operation.parts.length)
      return callerDefect("a staged array cannot finish without its complete reached plan", node.origin);
    const site = siteOf(body, node);
    if (!emitStatement(state, { ...site, kind: "array-finish", start: stage.start })) return false;
    pushOperand(lowering, held(stage.place, work.result, site));
    return true;
  }
  const child = work.argumentAt(argument);
  if (child === undefined) return callerDefect("a staged array has no selected part", node.origin);
  const source = child.kind === "SpreadElement" ? child.expression : child;
  if (!work.afterOperand) {
    lowering.work.push({ ...work, afterOperand: true }, { kind: "expression", node: source });
    return true;
  }
  let started = work.started;
  const value = popOperand(lowering, failure("an array argument has no evaluated operand", source.origin));
  const site = siteOf(body, source);
  const actualPart = () => {
    const part = work.operation.parts[position];
    if (part?.source.body !== body.body || part.source.node !== source.id)
      return callerDefect("a staged array part must name its actual authored operand", source.origin);
    return part;
  };
  const storeElement = (operand: Evaluated): boolean => {
    if (operand.storage !== work.operands[position])
      return callerDefect("an array scalar must retain its selected storage", site.origin);
    if (started === null) {
      if (work.prefix === null) return callerDefect("a pending array prefix requires the reached range", site.origin);
      work.prefix.push({ site, operand: null });
      pushOperand(lowering, operand);
    } else if (!emitStatement(state, { ...site, kind: "array-element", start: started.start, part: position, operand: operand.operand }))
      return false;
    position += 1;
    return true;
  };
  if (child.kind === "SpreadElement" && "role" in child.tsonic && child.tsonic.role === "finite-call-argument") {
    const tuple = lowering.typeOf(value.storage);
    if (tuple.kind !== "tuple" || value.operand.kind !== "place")
      return callerDefect("a finite rest spread requires its actual evaluated tuple", source.origin);
    const part = work.operation.parts[position];
    const first = part?.kind === "element" && part.source.body === body.body && part.source.node === source.id
      ? part.component : 0;
    if (first === null || !Number.isSafeInteger(first) || Object.is(first, -0) || first < 0 || first > tuple.elements.length)
      return callerDefect("a finite rest spread requires its actual first selected slot", source.origin);
    for (let component = first; component < tuple.elements.length; component += 1) {
      const element = tuple.elements[component];
      const part = actualPart();
      const storage = work.operands[position];
      if (element?.kind !== "required" || part.kind !== "element" || part.component !== component || storage === undefined)
        return callerDefect("a finite rest spread requires every selected required slot", source.origin);
      const place = tupleElementPlace(lowering, value.operand.place, component, element.type, site);
      if (place === null) return false;
      let selected: Evaluated | null;
      if (part.embedding.kind === "identity" && element.type === storage)
        selected = started === null ? readPlace(lowering, place, element.type, site) : held(place, storage, site);
      else {
        const operation = tupleArrayElementOperation(part, element.type, storage);
        if (operation === null) return callerDefect("a tuple rest slot requires its actual non-failing fit", source.origin);
        const conversion = siteOf(body, node);
        const destination = temporary(lowering, storage, conversion);
        if (destination === null || !emitStatement(state, { ...conversion, kind: "assign", place: destination, step: null,
          value: { kind: "convert", operation, operand: { kind: "place", place }, to: storage } })) return false;
        selected = held(destination, storage, site);
      }
      if (selected === null || !storeElement(selected)) return false;
    }
  } else if (child.kind === "SpreadElement") {
    const part = actualPart();
    if (position !== work.range || part.kind !== "spread" || started !== null || value.storage !== work.operands[position]
      || work.operation.holding === "in-place" && value.operand.kind !== "place" || work.prefix?.length !== position)
      return callerDefect("array construction requires its actual reached range", source.origin);
    started = startArray(lowering, work, value.operand);
    if (started === null) return false;
    for (let index = position - 1; index >= 0; index -= 1) {
      const value = popOperand(lowering, failure("a saved array prefix is incomplete", source.origin));
      if (value.storage !== work.operands[index]) return callerDefect("an array scalar must retain its selected storage", value.site.origin);
      const retained = work.prefix[index];
      if (retained === undefined) return callerDefect("a saved array prefix retains its actual source", node.origin);
      retained.operand = value.operand;
    }
    for (const [index, { site, operand }] of work.prefix.entries()) {
      if (operand === null) return callerDefect("a saved array prefix has no actual operand", site.origin);
      if (!emitStatement(state, { ...site, kind: "array-element", start: started.start, part: index, operand })) return false;
    }
    if (!emitStatement(state, { ...site, kind: "array-range", start: started.start, part: position })) return false;
    position += 1;
  } else {
    const part = actualPart();
    if (part.kind !== "element" || part.component !== null)
      return callerDefect("a scalar rest argument must retain its actual ordinary element", source.origin);
    if (!storeElement(value)) return false;
  }
  lowering.work.push({ ...work, argument: argument + 1, position, afterOperand: false, started });
  return true;
}
