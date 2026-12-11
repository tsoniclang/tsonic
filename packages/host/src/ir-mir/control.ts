import type { BlockId, PlaceId } from "../ids/contract.js";
import type { MirControlEdgeKind, MirControlProjection, MirTerminator, MirUnwind, VisitMirControlEdges } from "./contract.js";
import { hasUnwindKind } from "./completion.js";

function visitUnwindEdge<Stop>(unwind: MirUnwind, projection: MirControlProjection<Stop>): Stop | null {
  const unwindKind = unwind.kind;
  if (unwindKind !== "handler" && unwindKind !== "carry") return null;
  const kind = unwindKind === "carry" ? "carry" : "unwind";
  const stop = projection.admit(kind);
  if (stop !== null) return stop;
  if (projection.kind === "targets") return projection.visit(unwind.target);
  if (projection.kind === "topology") return projection.visit(kind, unwind.target);
  return projection.visit(kind, unwind.target, unwindKind === "handler" ? unwind.exception : null);
}

function visitAdmittedEdge<Stop>(projection: MirControlProjection<Stop>, kind: Exclude<MirControlEdgeKind, "unwind">,
  target: BlockId, write: { readonly destination: PlaceId | null } | null): Stop | null {
  if (projection.kind === "targets") return projection.visit(target);
  if (projection.kind === "topology") return projection.visit(kind, target);
  return projection.visit(kind, target, write === null ? null : write.destination);
}

export const visitControlEdges: VisitMirControlEdges = (terminator, projection) => {
  switch (terminator.kind) {
    case "goto": case "cleanup-enter": case "cleanup-discard": {
      const stop = projection.admit("normal");
      if (stop !== null) return stop;
      return visitAdmittedEdge(projection, "normal", terminator.kind === "cleanup-enter" ? terminator.entry : terminator.target, null);
    }
    case "switch": {
      const targets = terminator.targets;
      for (let index = 0; index < targets.length; index += 1) {
        const stop = projection.admit("normal");
        if (stop !== null) return stop;
        const target = targets[index];
        if (target === undefined) throw new TypeError("A MIR switch requires its actual indexed successor.");
        const visited = visitAdmittedEdge(projection, "normal", target.target, null);
        if (visited !== null) return visited;
      }
      const stop = projection.admit("normal");
      if (stop !== null) return stop;
      return visitAdmittedEdge(projection, "normal", terminator.otherwise, null);
    }
    case "check": case "call": case "invoke": case "interpolate": case "allocate-reference": {
      const kind = terminator.kind === "call" && terminator.callee.kind === "body" && terminator.callee.completion === "join" ? "resume" : "normal";
      const stop = projection.admit(kind);
      if (stop !== null) return stop;
      return visitAdmittedEdge(projection, kind, terminator.next, terminator.kind === "check" ? null : terminator)
        ?? visitUnwindEdge(terminator.unwind, projection);
    }
    case "absence-test": case "indexed-test": {
      const value = projection.admit("normal");
      if (value !== null) return value;
      const next = visitAdmittedEdge(projection, "normal", terminator.kind === "absence-test" ? terminator.absent : terminator.next, null);
      if (next !== null) return next;
      const done = projection.admit("normal");
      if (done !== null) return done;
      return visitAdmittedEdge(projection, "normal", terminator.kind === "absence-test" ? terminator.present : terminator.done, null);
    }
    case "array-start": {
      const stop = projection.admit("normal");
      if (stop !== null) return stop;
      return visitAdmittedEdge(projection, "normal", terminator.next, null)
        ?? visitUnwindEdge(terminator.extentFailure, projection) ?? visitUnwindEdge(terminator.allocationFailure, projection);
    }
    case "await": case "yield": case "delegate": {
      const stop = projection.admit("resume");
      if (stop !== null) return stop;
      const resume = visitAdmittedEdge(projection, "resume", terminator.resume, terminator);
      if (resume !== null) return resume;
      if (terminator.kind !== "await") {
        const endStop = projection.admit("suspension-return");
        if (endStop !== null) return endStop;
        const returned = terminator.return;
        const end = visitAdmittedEdge(projection, "suspension-return", returned.target, returned);
        if (end !== null) return end;
      }
      return visitUnwindEdge(terminator.unwind, projection);
    }
    case "throw": case "unwind-propagate": return visitUnwindEdge(terminator.unwind, projection);
    case "cleanup-resume": case "return": case "unreachable": return null;
  }
};

export function isCompletionControl(terminator: MirTerminator): boolean {
  return terminator.kind === "cleanup-enter" || terminator.kind === "cleanup-resume" || terminator.kind === "cleanup-discard"
    || terminator.kind === "unwind-propagate" || hasUnwindKind(terminator, "carry");
}
