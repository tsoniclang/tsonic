# Common writer outline

Use this outline below each compiler's `src/emit`. The [five reads](../../shared/design/hld/bodies.md#2-interface) are the complete body interface. Names in the right column are functions. A row with several functions groups closely related operations. The names apply to JavaScript, Mojo, Rust and C# wherever the work is the same. Native tree building, type layout, ABI, adapters, runtime, names and printing remain local to the target.

| File | Functions |
| --- | --- |
| body.ts | writeBody |
| frame/source.ts | selectedBody |
| frame/bindings.ts | binding, retained |
| frame/events.ts | eventAt, outcomesAt |
| frame/frame.ts | Frame holds the native output under construction |
| expressions/expression.ts | writeExpression, writeUse, writeLiteral, writeRead, writeProjection, writeTypeTest, writeCast, writeScalar, writeNegate, writeCompare, writePrefix, writeConditional, writeShortCircuit, writeCoalesce, writeConstruct, writeFill, writeInterpolate, writeFunctionValue, writeCall, writeStart, writeWait |
| expressions/construction.ts | installField, appendRange, installGroup |
| expressions/calls.ts | handoff, invoke |
| expressions/places.ts | selectPlace, observe, save |
| statements/statement.ts | writeStatement, writeSequence, writeEvaluate, writeDeclare, writeDestructure, writePatternCheck, writeStore, writeUpdate, writeSplit, writeBranch, writeChoose, writeLoop, writeTraversal, writeProtected, writeReturnValue, writeThrowValue, writeBreakLoop, writeContinueLoop, writeCloseBody, writeOffer |
| statements/iteration.ts | request, deliver, exhaust, close |
| statements/stores.ts | replace, install |
| statements/exits.ts | depart, arrive |
| cleanup/entries.ts | projectCleanup, enterCleanup |
| cleanup/ordered.ts | writeOrdered |
| cleanup/general.ts | writeGeneral |
| cleanup/ends.ts | writeEnd, applyChanges |
| suspension/resume.ts | suspend, resume |
| suspension/close.ts | closeUnopened, closePaused |

## Direction of calls

1. `writeBody` obtains the closed instance or closure through `selectedBody`, which calls `selection.body(number, domain)`. Use the dense selected device number in the device domain. Name parameters, captures, implicit inputs and result from the selected signature. `binding` reads `body.binding(id)` in the order of `SelectedBody.bindings`, choosing each native home once. `projectCleanup` calls `body.cleanup(retained)` once for that representation. For a garbage-collected target without physical release obligations the set is empty. Observable ends and guard changes remain.
2. `writeStatement` starts at the root. It reads `body.statement(id)` and dispatches by kind. `writeUse` handles an operand edge. `writeExpression` reads `body.expression(id)` and dispatches by kind. Keep each mutually recursive family in its dispatch file. The remaining files take the corresponding selected facts and native fragments without importing a dispatcher. Statements call expressions. Expressions never call statements. A function value refers to a separately selected body.
3. Keep source order, including the location of each prefix inside its parent. Emit `writePatternCheck` at its own sequence position, after any preceding defaults. Select a store's destination once. Only the writing arm of `Store.condition` evaluates the right side, replaces and installs. Grow in place only with the supplied permission for that matching store. Visit a call's callee, receiver and inputs in that order before its handoff. Enter each decision arm, loop phase, handler and finalizer only at the specified edge. `eventAt` uses the point's node family and phase for a direct read. `outcomesAt` selects the supplied waiting and closing context.
4. At `depart` sample the projected entry's guards before any transfer or entry changes. Apply each change once. `writeOrdered` follows the supplied suffix. `writeGeneral` follows supplied actions and guard edges. A failing end takes the residual departure. When the old end fails, the required installation still runs once. Arrival never installs again. `arrive` transfers the surviving result or failure. Prefer native scope and transfer when they express the whole answer. Suspension uses the same entries for cancellation and close.
5. Only the private native representation and its spelling vary. Additional native operations live below these functions. There is no parallel visitor over verification instructions and no writer pass to rediscover a construct, an effect or a lifetime.
