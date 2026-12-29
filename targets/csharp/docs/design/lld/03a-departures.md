# 3a. Departures and release cases

Use the indicated output only for the checked input listed. A dash means no extra C# statement. The consumer still honors the fact. Part 3 supplies all actions in the half-open interval from first to after. Control may fall through only to its actual lexical successor. An explicit continuation must carry a pending result, error or close across a finalizer that can change it.

| in the checked program | you write | usual form | when | lower form | reason |
|---|---|---|---|---|---|
| ReturnExit | `return f()` | `return f();` | no pending replacement | save result across finish | a failed finish can require ending returned ownership |
| BreakExit | `break` | `break;` | nearest loop | branch to checked outer exit | a named outer break skips two loops |
| ContinueExit | `continue` | `continue;` | nearest matching step | branch to named step | an outer continue must step the outer loop only |
| ThrowExit | `throw e` | `throw e;` | checked error | attach checked failure site | an error raised from cleanup can enter another handler |
| Handler | `catch(e){g(e)}` | `catch(Fault e){g(e);}` | checked protected region | route pending failure | an inner finish can fail while leaving the body |
| Finalizer | `finally{g()}` | `finally { g(); }` | CLR replacement rules match | pending exit and explicit dispatch | C# forbids a return from finally |
| No visible end | `const a=[1,2]` | no statement | no checked observable end reachable | — | GC reclaims storage |
| Visible end | `move(ticket).close()` | `ticket.Close();` | explicit transfer | guard conditional obligation | moving in one branch precludes an unconditional second finish |
| Several ends | `let a=f(); let b=g();` | nested try/finally | same checked sequence and failure | typed pending frames | deep lists of owners must end in the checked order even when one end fails |

## Verified departures

| member | example | checked distinction | C# form or constraint |
|---|---|---|---|
| Catch | `try { f() } catch (e) { g(e) }` | Protect.handler, including cleanup errors | Catch language failures including those from cleanup. |
| Finally | `try { f() } finally { g() }` | Protect.finalizer, pending and continuations | Use finally for compatible exits. Dispatch a displaced return outside the CLR finally. |
| Lexical owner | `let t=acquire()` | Scope, verified duties and exit | Use a CLR disposal scope only if order, transfer and all failure routes match. |
| EnterBody | `function f(): void {}` | Root entry | Run entry flag changes before the first body operation. |
| Edge | `f()` | Operation and way | Run its exit actions in order before the successor. |
| Empty | `if (b) {}` | Empty block identity | Run empty-block actions before fallthrough. An empty block may still release. |
| Replace | `x = y` | Held incoming value and old parts | Save the incoming value, end occupied storage and install once on the specified routes. |
| Shorten | `xs.clear()` | Detached range | Detach the suffix before its first end. |
| Suspend | `await t` | Actual pause and frame | Save required frame fields and register the close route before yielding control. |
| FailedEnd | `xs.clear()` | Suffix after consumed duty | Start the failed action’s remaining tail. Never repeat that action. |
| completed | `f()` | Normal edge | Continue at the verified normal successor. |
| failed | `throwingCall()` | Operation error | Deliver the checked error after this edge’s actions. |
| closed | `yield x` | Immediate close | Run the close route before returning to the closer. |
| left | `break` | Transfer | Use the explicit source exit after all intervening actions. |
| yes | `if (b) f()` | True block | Execute only the true block. |
| no | `if (b) f(); else g()` | False block | Execute only the false block. |
| ended | `for (const v of xs) f(v)` | Exhaustion block | Exit iteration without reading an item or swallowing a failure. |
| Normal | `f()` | Ordinary reason | Fall through after the normal tail. |
| Returning | `return x` | Saved transfer | Keep the pending result through all successful ends. |
| Raising | `throw e` | Error slot | Propagate the winning error after the required cleanup. |
| Breaking | `break` | Leave loop | Exit the selected loop after its checked tail. |
| Continuing | `continue` | Enter step | Resume at the selected step after its checked tail. |
| ClosingBody | `await t` | Closing with optional error | Deliver close after outstanding requests and ends resolve. |
| Result.Void | `return` | No occupant | Use return without a value. |
| Result.Value | `return x` | Slot, type and mode | Transfer the pending value once on success. |
| Possible | `f()` | Route and first action | Emit the reached path and its checked work. |
| Impossible | `if (false) f()` | Proof id | Emit nothing for this alternative. |
| Unreachable | `if (false) f()` | No entry | Emit nothing for an unreachable edge. |
| ExcludedArm | `if (x !== null) see(x)` | Branch proof | Omit only the excluded arm. |
| ResolvedEffect | `infallible()` | Excluded error | Omit only the disproved failure path. |
| ProvedCheck | `a[0]` | Admitted bound when a check exists | Omit the separate language guard for this exact check. Keep safe array access. |
| NoSuchOutcome | `!ok` | Inapplicable outcome | Emit nothing for a nonexistent outcome. |
| First | `{ f() }` | Block entry | Enter the first operation in the supplied block. |
| Next | `f(); g()` | Next operation | Fall through to the next checked operation. |
| Completed | `if (ok) f()` | Enclosing completion | Continue at the enclosing normal successor. |
| LoopBody | `while (ok) f()` | Start round | Enter the body, bypassing the step only on this edge. |
| LoopStep | `continue` | Run step | Run the selected step exactly once. |
| AfterLoop | `break` | Loop completion | Continue after the selected loop, skipping its step. |
| Paused | `await t` | Contextual frame | Keep state in the suspended activation. Execute no resume work yet. |
| ResumeWaiting | `finally { f() }` | Restore saved route | Reinstate the saved exit after the finalizer completes normally. |
| Caller | `return x` | Deliver result | Return the result to the caller. |
| CallerError | `throw e` | Deliver error | Propagate the pending Fault to the caller. |
| Closer | `yield x` | Close with optional failure | Deliver the checked close outcome once. |
| Stop | `stop()` | Terminal destination | No successor. If a nonreturning provider returns, report the broken contract. |
| RunEnd | `{ const t = open() }` | Release place, type, guard and plain | Run the hook or release only the selected live owner. |
| Select | `if (b) take(move(x))` | Select path, then suffix | Choose the checked continuation by its supplied flag. |
| Install | `x = move(y)` | Install once even after old end fails | Install the saved replacement once, even after an old end fails where specified. |
| EndRemaining | `xs.clear()` | Advance cursor before each end | Visit only the remaining live parts in their supplied order. |
| Lose | `try { return x } finally { throw e }` | Dispose displaced result or relinquish loan | End a displaced owned result, or relinquish its loan without ending the referent. |
| Always | `{ const x = open() }` | Unconditional duty | Emit the visible duty without an occupancy test. |
| ByFlag | `if (ok) consume(move(x))` | Test occupancy bit | Test the checked occupancy flag before the action. |
| IfReady | `yield item` | Unclaimed offer at close | Test the unclaimed offer on close before ending it. |
| FirstStore | `let x = f()` | No old occupant | Initialize without reading or ending the old slot. |
| Occupied | `x = f()` | Old parts | End old live parts before installation. |
| Replacement.Conditional | `if (b) consume(move(x)); x = f()` | Flag selects replacement | Test occupancy and follow the selected replacement route. |
| Whole | `x = move(y)` | Remaining whole storage | Use the entire indicated remaining storage. |
| Range | `xs.resize(0, v)` | Detached interval | Use the detached half-open interval and no other element. |
| ReverseDeclaration | `{ const p = makePair() }` | Complete fields, last first | End live fields from last declaration to first. |
| DescendingIndex | `xs.clear()` | Elements, last first | End live elements from greatest index to least. |
| NoEnd | `const n = 1` | No release | No statement, flag, jump or protected region. |
| Storage | `let xs: int32[] = []` | Storage only | No statement for GC reclamation. Keep any nested observable ends. |
| Cleanup | `const x = open()` | Hook then remaining parts | Run the hook before remaining live parts. |
| FieldPart | `p.x` | Owned field | Project the specified field only. |
| ArmPart | `x: A \| B` | Active payload | Select only the active tagged payload. |
| ElementsPart | `xs: X[]` | Live elements | End the specified live elements in order. |
| PayloadPart | end an initialized cell | Payload of a closed owner | Follow the selected payload end once. An opened cell no longer owns it. |
| Partial construction | `new X(f())` | Reverse acquisition before completion | Unwind in reverse acquisition order until Complete. |
| FlagChange at Start | `x = v` | Guarded update at departure | Apply the supplied change at departure if a surviving action reads it. |
| FlagChange at Action | `xs.clear()` | Ordered action change, unless flag | Apply the supplied change at the exact action, observing its guard. |
| NeverFails | `return 1` | No escaping failure | No escaping error path. Keep reached internal handlers. |
| ReleaseFailureOnly | `{ const s = items() }` | Only an end can fail | Keep the cleanup failure route even without a written throw. |
| WrittenFailurePossible | `throw e` | Written error path | Keep body and release failures in their verified priority order. |

## Access and retention

| member | example | checked distinction | C# form or constraint |
|---|---|---|---|
| OriginExtent.Leaf | `return p.x` | ResultOrigin path, access and input depth | Select only the leaf source site. |
| OriginExtent.Common | `return p` | ResultOrigin path, access and input depth | Select the common source site of the indicated components. |
| OriginExtent.Subtree | `return p.items` | ResultOrigin path, access and input depth | Keep the supplied subtree of sites. |
| UseAction.Read | `x+y` | Use order, support and until | Read at the checked observation point. |
| UseAction.Change | `xs.add(x)` | Use order, support and until | Pass mutable access to the actual place. |
| UseAction.Take | `move(x)` | Use order, support and until | Transfer ownership at this operation. |
| UseAction.Put | `x=y` | Use order, support and until | Install following the replacement plan. |
| UseAction.Lend | `see(x)` | Use order, support and until | Lend the original place until the specified last use. |
| UseAction.End | `xs.clear()` | Use order, support and until | Run only the selected observable work. |
| Subject.PlaceId | `p.x` | Use.subject | Resolve the ordered path from its root. |
| Subject.SlotId | `f(g())` | Use.subject | Refer to the actual local, input or capture. |
| Subject.ConstantId | `f(1)` | Use.subject | Use the closed constant without ownership of a temporary. |
| Recipient.PlaceId | `p.x=v` | Use.recipient | Transfer to the selected path. |
| Recipient.SlotId | `const y=x` | Use.recipient | Transfer into the destination slot. |
| Recipient.Callee | `f(x)` | Use.recipient | The callee owns the transferred inputs after handoff. |
| Recipient.Thread | `saveReport()` | Use.recipient | Transfer result ownership to the selected worker. |
| Recipient.None | `return v` | Use.recipient | No receiving store. |
| Retained.TypeId | `new X()` | project on checked actions and flags | Keep only the selected type policy. |
| Retained.PlaceId | `p.x` | project on checked actions and flags | Keep only the marked place action. |
| Retained.RemainingPartsId | `xs.clear()` | project on checked actions and flags | Project onto the exact remaining live parts. |
| Retained.ActionId | `x=y` | project on checked actions and flags | Keep the selected action and its dependent flags. |
| FunctionEnd.absent | `return f` | Use full type effect | Preserve the possible environment end from the full type. |
| FunctionEnd.empty | `const f = twice` | Environment free supplier | Pass a static method group with no environment end. |
| FunctionEnd.closure | `const f = () => x` | Proved nonthrowing supplier | Elide only the disproved failure route. Preserve any observable closure end. |

## Failure sites

| member | example | checked distinction | C# form or constraint |
|---|---|---|---|
| Fault.ZeroDivisor | `x/y` | Language error and failed or left route | `throw Fault.At(site,Messages.ZeroDivisor)` |
| Fault.ShiftRange | `x<<n` | Language error and failed or left route | `throw Fault.At(site,Messages.ShiftRange)` |
| Fault.ConversionRange | `int32(f)` | Language error and failed or left route | `throw Fault.At(site,Messages.ConversionRange)` |
| Fault.Bounds | `xs[i]` | Language error and failed or left route | `throw Fault.At(site,Messages.Bounds)` |
| Explicit throw | `throw e` | Leave with error | Throw the same owned error with its original message, payload and site. |
