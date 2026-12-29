# LLD for HLD 05 §§9 and 10. One stable completion allocation owns the
# outcome. A worker and a join right hold one noncopyable claim each.
# One atomic decrement per claim replaces concurrent ArcPointer
# destruction. No result, lock or condition access follows release.
# On creation failure the rejected job and the local join claim release
# independently. A discarded join right never blocks a detached worker.
struct _Completion[T: Deinitable & Movable](Movable):
    var owners: Atomic[Int32]
    var lock: Lock
    var changed: Condition
    var ready: Optional[Outcome[Self.T]]

    def __init__(out self):
        """Initialize both claims, an empty outcome and its synchronization before starting."""
        ...

@fieldwise_init
struct _Claim[T: Deinitable & Movable](Movable):
    var _at: Pointer[_Completion[Self.T], MutUntrackedOrigin]

    def ptr(self) -> Pointer[_Completion[Self.T], MutUntrackedOrigin]:
        """Use the stable cell under the existing lock while this claim lives."""
        ...

    def __deinit__(deinit self):
        """The atomic transition from one to zero alone destroys and frees the cell."""
        ...

@fieldwise_init
struct Thread[T: Deinitable & Movable](Movable):
    var state: _Claim[Self.T]

    def join(deinit self, place: StaticString) raises Failure -> Self.T:
        """Retest under the lock. Take once, unlock, release the claim and open the outcome."""
        ...

@fieldwise_init
struct _Dedicated[W: Transfer](FinishedJob):
    var work: Self.W
    var state: _Claim[Self.W.Result]

    def finish(deinit self, worker: Bool):
        """Retire thread-local claims. Publish under lock, unlock, notify, then drop the worker claim."""
        ...

def startthread[W: Transfer](var work: W, place: StaticString) raises Failure -> Thread[W.Result]:
    """Construct exactly two claims before launch. Transfer one to the job and one to the caller."""
    ...
