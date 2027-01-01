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

# Job admission and queue transitions run under the same lock. Complete or retire detached jobs outside it.
# Maximum number of worker reservations for this pool.
comptime most = 4

# Type-erased queue entries must retain the matching completion operation.
trait FinishedJob(Deinitable, Movable):

    def finish(deinit self, worker: Bool):
        """Consume the job on a worker or on the refusal path. A refused launch cannot claim a worker."""
        ...

# Own one unclaimed job, its typed entry point and its matching destructor.
struct Order(Movable):
    var at: Raw
    var run: def(Raw, Bool) thin -> None
    var drop: Drop

    def __init__[J: FinishedJob](out self, var job: J):
        """Allocate the job and install matching run and discard operations for J."""
        ...

    def __deinit__(deinit self):
        """Retire only a job that never ran."""
        ...

    def finish(deinit self, *, worker: Bool):
        """Transfer the allocation to its selected runner once with the actual worker status."""
        ...

def runjob[J: FinishedJob](at: Raw, worker: Bool):
    """Move out the sole J, release its empty block and finish the job."""
    ...

def dropjob[J: FinishedJob](at: Raw):
    """Destroy the initialized unclaimed J, then free its allocation."""
    ...

# Only the suffix starting at first holds unclaimed work. Track reserved starts, idle workers and closure under the pool lock.
struct Queue(Movable):
    var orders: List[Optional[Order]]
    var first: Int
    var threads: Int
    var idle: Int
    var closed: Bool

    def __init__(out self):
        """Begin open with no jobs or worker reservations."""
        ...

    def next(mut self) -> Optional[Order]:
        """Transfer the oldest pending order or return absence. Compaction can only write into vacant entries."""
        ...

    def drain(mut self) -> List[Optional[Order]]:
        """Detach all entries together and reset the cursor. Claimed entries remain empty."""
        ...

    def add(mut self, var order: Order) -> Bool:
        """Enqueue in arrival order. Reserve any required new worker before reporting the need to launch."""
        ...

# Keep queue and synchronization at stable addresses. Atomic ownership changes are independent of locked queue writes.
struct Pool(Movable):
    var lock: Lock
    var condition: Condition
    var owners: Atomic[Int32]
    var queue: Queue

    def __init__(out self):
        """Initialize synchronization, the queue and one owner before publication."""
        ...

# One counted owner of the pool. No operation replaces the whole shared pool.
struct PoolShare(FinishedJob):
    var at: Pointer[Pool, MutUntrackedOrigin]

    def __init__(out self):
        """Create the first owner or increment the count on the existing pool before sharing its address."""
        ...

    def __init__(out self, *, other: Self):
        """Create the first owner or increment the count on the existing pool before sharing its address."""
        ...

    def __deinit__(deinit self):
        """Only the last owner destroys the pool and frees the allocation."""
        ...

    def submit[J: FinishedJob](self, var job: J):
        """Enqueue and notify under the lock. Start a reserved worker only after unlocking."""
        ...

    def start(self):
        """Transfer one pool right to a new worker or account for the refused reservation."""
        ...

    def refused(self):
        """Cancel one reserved start under lock. Only the last refusal drains the unstaffed queue for completion outside the lock."""
        ...

    def close(self):
        """Mark closed, detach pending work and wake all workers. Release unstarted work after unlocking without waiting for active jobs."""
        ...

    def finish(deinit self, worker: Bool):
        """Claim work under lock and execute without it. Recheck the queue after each wait. Exit once closed and drained."""
        ...

def retirethread() -> Optional[Failure]:
    """Close admission before draining this thread's published claims. An unopened registry has nothing to retire."""
    ...

def threadstate[T: Defaultable & Deinitable & Movable](
    number: Int, place: StaticString, end: _Retire = _dropcell[T]
) raises Failure -> Pointer[T, MutUntrackedOrigin]:
    """The selected number identifies one concrete T and retirement function. Keep its address stable through nested calls and reject access during retirement."""
    ...

def publishthread(number: Int):
    """Publish only a successfully initialized reservation of the calling thread in its live registry."""
    ...
