# 0. Verifying cleanup

[The checked program](checked-program.md#5-control-releases-and-failure) owns the exit grammar and execution order. This chapter describes how to check those answers. [Implementation files](construction-and-queries.md#files) assign the work.

## Verification

From the block tree and incoming places, enumerate each applicable start and context. Compare its submitted route with the duties in that state, inside out. At a failed end remove the consumed duty before checking the suffix. Include the pending installation, return, saved error or close. At resumption compare the rest of that same start’s scope intervals with the saved route. Do not charge them to the operation that originally entered the finalizer.

At a pause compare required backing places and indices with the continuation and close obligations separately. A request held by the frame cannot also be a live body owner. Check the right and occupancy of the offered item both before and after handoff. An exception inside the handler of a constructor can still leave the receiver live. Verify whole and partial exits separately.

## Independent tests

Use hand-authored bodies with independently expected recipients and ordered effects. Mutate one fact at a time and require refusal of the inconsistent program before any target sees it.

| Case | Distinguishing observation |
| --- | --- |
| [Ticket](checked-program.md#one-body-from-source-to-departures) with zero and three successful rounds | Normal, failed call, failed delivery and closed wait each reach record and the ticket end once. Only close ends the outstanding work. |
| A program class `HeldTicket` owns one external `Ticket`. Its hook closes a sequence. | Even if close fails, end the field once, then deliver the error to the caller or closer. Reject the mutation that gives the hook to an external class. |
| Yield, then close before and after handoff | The first producer ends the item. The second leaves it to its recipient. A failed end continues with the remaining actions. |
| Return displaced by a failing end | An ordinary result is lost at the selected region. A constructor handler can still read and complete its receiver. |
| Two orders of field arrival, then replacement | Check reverse acquisition until complete. Replacement retains rank, even on a failed old end. |
| Nested map with a failing value end | End its descendants, then its key, then the previous live entry. Finish pending work before delivering the last error. |
| Protected write whose suffix fails | No replacement occurs. The handler observes the original text. On a failure of old disposal after replacement begins the handler observes the installed value. |
