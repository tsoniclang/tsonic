# LLD for HLD 05 §§9 and 10. One shared allocation owns the outcome.
# The worker and sole join right each retain an ArcPointer throughout
# their last access. The worker unlocks after publication and before
# notification. A joiner acquires the same lock before testing and
# reacquires it after each wait. No loan of the outcome spans a wait.
#
# Mojo 1.3 std/memory/arc_pointer.mojo drop_strong releases on each
# fetch_sub. The final fetch_sub reads the release sequence, then an
# acquire fence precedes destruction. ThreadSanitizer misses that fence.
# Only claim.mojo and scope.mojo in thread mode may suppress this
# destructor for _Completion. Run a racy control under the identical
# checker options and require a data race report and nonzero exit.
# PoolShare retains a stable pool independent of changes to its queue.
# No whole-record mutable call may write a stale owner count back.
struct _Completion[T: Deinitable & Movable](Movable):
    var lock: Lock
    var changed: Condition
    var ready: Optional[Outcome[Self.T]]

    def __init__(out self):
        """Initialize an empty outcome and its synchronization before launch."""
        ...

@fieldwise_init
struct Thread[T: Deinitable & Movable](Movable):
    var state: ArcPointer[_Completion[Self.T]]

    def join(deinit self, place: StaticString) raises Failure -> Self.T:
        """Retest under the lock. Take once, unlock, drop the join right and open the outcome."""
        ...

@fieldwise_init
struct _Dedicated[W: Transfer](FinishedJob):
    var work: Self.W
    var state: ArcPointer[_Completion[Self.W.Result]]

    def finish(deinit self, worker: Bool):
        """Retire thread-local claims. Publish under lock, unlock, notify, then drop the worker right."""
        ...

def startthread[W: Transfer](var work: W, place: StaticString) raises Failure -> Thread[W.Result]:
    """Share the completion once. The rejected job drops its own copy on launch failure."""
    ...
