# LLD. The active release step owns the address. A queued continuation keeps the
# storage stable through its final use. No address can outlive that obligation.
comptime Address = Pointer[NoneType, MutUntrackedOrigin]

def addressof[T: AnyType](ref place: T) -> Address:
    """Erase the type of a stable place held exclusively by the release plan. The selected step retains its type and live parts."""
    ...

def placeat[T: AnyType](at: Address) -> ref[MutUntrackedOrigin] T:
    """Restore only the step's matching T at the original alignment and address. Access only parts still live in this step."""
    ...

def makeblock[T: Movable](var value: T) -> Pointer[T, MutUntrackedOrigin]:
    """Transfer into exactly one initialized allocation of T. Return sole ownership of the allocation and payload."""
    ...

def freeblock[T: AnyType](at: Pointer[T, MutUntrackedOrigin]):
    """Free a uniquely owned allocation once after its payload has been taken or ended and its last loan is over."""
    ...

def stepbox[T: Movable](ref box: Box[T], mut releases: Releases, step: UInt32):
    """Schedule the free below the payload step. The box has given up both obligations even if the payload end fails."""
    ...

def stepblock(object: Pointer[NoneType, _], mut releases: Releases, step: UInt32):
    """Transfer one obligation for the allocation to the stack. Zero frees an empty block, any other step processes a live payload."""
    ...

def stepobject(object: Pointer[NoneType, _], mut releases: Releases, step: UInt32):
    """Push the free first and the payload second. Run both, including after a failure."""
    ...

def stepmaybe[T: Movable](ref place: Optional[T], mut releases: Releases, step: UInt32):
    """Enqueue only a present payload, once, while the optional remains in place."""
    ...

def stepmaybebox[T: Movable](ref place: Optional[Box[T]], mut releases: Releases, step: UInt32):
    """Only a present box transfers its payload and free obligations to stepbox."""
    ...

def steplist[T: Movable](ref list: List[T], mut releases: Releases, step: UInt32):
    """Part zero starts at the length. On resumption part minus one is the live prefix length. Save the continuation below the last live element, then free the list only at prefix length zero."""
    ...

def steparray[T: Movable, count: Int](ref array: Array[T, count], mut releases: Releases, step: UInt32):
    """Queue each element in increasing index order, so consumption runs from last to first. The array remains stable throughout."""
    ...
