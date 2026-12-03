import type { HasMirValueReadAt, MirBlock, MirBody, MirClosureCapture, MirOperand, MirStorageExposureVisitor, MirTerminator } from "./contract.js";

export function visitStorageExposures<Stop>(body: MirBody, visitor: MirStorageExposureVisitor<Stop>): Stop | null {
  const captures = (rows: readonly MirClosureCapture[], block: MirBlock, placed: Extract<MirTerminator, { readonly kind: "call" }> | null): Stop | null => {
    for (let index = 0; index < rows.length; index += 1) {
      const stop = visitor.admit();
      if (stop !== null) return stop;
      const capture = rows[index];
      if (capture === undefined) throw new TypeError("ir-mir: a verified storage exposure has a dense capture list");
      const visited = visitor.capture(capture, block, placed);
      if (visited !== null) return visited;
    }
    return null;
  };
  for (let position = 0; position < body.blocks.length; position += 1) {
    const stop = visitor.admit();
    if (stop !== null) return stop;
    const block = body.blocks[position];
    if (block === undefined) throw new TypeError("ir-mir: a verified storage exposure has a dense block list");
    for (let index = 0; index < block.statements.length; index += 1) {
      const statementStop = visitor.admit();
      if (statementStop !== null) return statementStop;
      const statement = block.statements[index];
      if (statement === undefined) throw new TypeError("ir-mir: a verified storage exposure has a dense statement list");
      if (statement.kind !== "assign") continue;
      const value = statement.value;
      const visited = value.kind === "address-of" ? visitor.address(value.place)
        : value.kind === "closure" ? captures(value.captures, block, null) : null;
      if (visited !== null) return visited;
    }
    const terminator = block.terminator;
    if (terminator.kind !== "call") continue;
    for (let index = 0; index < terminator.arguments.length; index += 1) {
      const argumentStop = visitor.admit();
      if (argumentStop !== null) return argumentStop;
      const argument = terminator.arguments[index];
      if (argument === undefined) throw new TypeError("ir-mir: a verified storage exposure has a dense argument list");
      if (argument.kind !== "place") continue;
      const visited = visitor.address(argument.place);
      if (visited !== null) return visited;
    }
    if (terminator.callee.kind === "body") {
      const visited = captures(terminator.callee.captures, block, terminator);
      if (visited !== null) return visited;
    }
  }
  return null;
}
export const hasValueReadAt: HasMirValueReadAt = (body, block, statement, place, admit) => {
  let stopped: ReturnType<typeof admit> = null;
  const paid = (): boolean => (stopped ??= admit()) === null;
  const offer = (read: () => MirOperand | null | undefined): boolean => {
    if (!paid()) return false;
    const operand = read();
    return operand?.kind === "place" && operand.place === place;
  };
  const each = <Value>(rows: readonly Value[], read: (row: Value | undefined) => MirOperand | null | undefined): boolean => {
    for (let position = 0; position < rows.length; position += 1) {
      if (offer(() => read(rows[position]))) return true;
      if (stopped !== null) return false;
    }
    return false;
  };
  const inspect = (): boolean => {
    if (!paid()) return false;
    const at = body.blocks[block];
    if (at?.id !== block || !paid()) return false;
    if (statement !== null) {
      const row = at.statements[statement];
      if (row?.kind === "array-element") return offer(() => row.operand);
      if (row?.kind !== "assign" || !paid()) return false;
      const value = row.value;
      switch (value.kind) {
        case "use": case "unary": case "convert": return offer(() => value.operand);
        case "binary": return offer(() => value.left) || offer(() => value.right);
        case "aggregate": {
          if (!paid()) return false;
          const aggregate = value.aggregate;
          switch (aggregate.kind) {
            case "object": case "record": return each(aggregate.fields, field => field?.value);
            case "array": case "tuple": case "fixed-array": return each(aggregate.elements, operand => operand);
          }
        }
        case "address-of": case "closure": return false;
      }
    }
    const term = at.terminator;
    switch (term.kind) {
      case "return": return offer(() => term.value);
      case "array-start": return offer(() => term.range);
      case "switch": case "await": case "yield": case "throw": return offer(() => term.operand);
      case "delegate": return offer(() => term.iterator);
      case "invoke": return paid() && each(term.operands, operand => operand);
      case "call": return offer(() => {
        const callee = term.callee;
        return callee.kind === "indirect" ? callee.operand : null;
      })
        || offer(() => term.receiver) || paid() && each(term.arguments, argument => argument?.kind === "value" ? argument.operand : null);
      case "check": case "indexed-test": {
        if (!paid()) return false;
        const view = body.places[term.place]?.base;
        if (view?.kind !== "checked") return false;
        if (view.place === place) return true;
        const projection = view.projection;
        return projection.kind === "index" && offer(() => projection.operand);
      }
      case "goto": case "class-allocate": case "unwind-propagate": case "unreachable":
      case "cleanup-enter": case "cleanup-resume": case "cleanup-discard": return false;
    }
  };
  const value = inspect();
  return stopped ?? { kind: "complete", value };
};
