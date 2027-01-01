# A failure owns its diagnostic and shares one listener decision across copies.
# Keep source position, message, optional provider metadata and a single atomic claim. Never infer a native error number from ambient state.
struct Failure(Copyable, Movable):
    var text: String
    var place: String
    var kind: Optional[UInt32]
    var code: Optional[Int32]
    var name: Optional[String]
    var _claim: ArcPointer[Atomic[UInt8]]
    var cause: Optional[Error]
    var number: Optional[ErrNo]

    def __init__(out self, var text: String, var place: String):
        """Take the text, own a copy or transfer of the location, start unclaimed and leave all optional metadata absent."""
        ...

    def __init__(out self, var text: String, place: StaticString):
        """Take the text, own a copy or transfer of the location, start unclaimed and leave all optional metadata absent."""
        ...

    def claim(self) -> Bool:
        """Atomically mark the shared failure as offered. Exactly the first caller returns true."""
        ...

    def offered(self) -> Bool:
        """Observe the shared claim without changing it."""
        ...

def raiseHost(
    kind: Optional[UInt32], code: Optional[Int32], name: Optional[String],
    message: String, place: String,
) raises Failure -> Never:
    """Preserve the supplied host metadata, message and location in one newly raised Failure."""
    ...

def makefailure(var text: String, place: StaticString) -> Failure:
    """Construct a failure at the given site only on the failed path."""
    ...

def fromnative(var error: Failure, place: StaticString) -> Failure:
    """Preserve an existing Failure and claim. Otherwise attach the supplied Error or ErrNo when available, using the call site. For other types use their writable text or reflected type name."""
    ...

def fromnative(error: Error, place: StaticString) -> Failure:
    """Preserve an existing Failure and claim. Otherwise attach the supplied Error or ErrNo when available, using the call site. For other types use their writable text or reflected type name."""
    ...

def fromnative(number: ErrNo, place: StaticString) -> Failure:
    """Preserve an existing Failure and claim. Otherwise attach the supplied Error or ErrNo when available, using the call site. For other types use their writable text or reflected type name."""
    ...

def fromnative[T: Movable & Deinitable](var error: T, place: StaticString) -> Failure:
    """Preserve an existing Failure and claim. Otherwise attach the supplied Error or ErrNo when available, using the call site. For other types use their writable text or reflected type name."""
    ...

def divisor(place: StaticString) -> Failure:
    """Construct the shared division-by-zero diagnostic at the supplied location."""
    ...

def overflow(place: StaticString) -> Failure:
    """Construct the shared arithmetic overflow failure at the supplied location."""
    ...

def shiftrange(place: StaticString) -> Failure:
    """Construct the shared invalid shift-count failure at the supplied location."""
    ...

def conversion(place: StaticString) -> Failure:
    """Construct the shared invalid numeric conversion failure at the supplied location."""
    ...

def bounds(place: StaticString) -> Failure:
    """Construct the shared out-of-bounds failure at the supplied location."""
    ...

def wrongorder(place: StaticString) -> Failure:
    """Construct the shared reversed-range failure at the supplied location."""
    ...

def wrongarm() -> Never:
    """Abort before projecting a payload with an impossible tag. This is a compiler defect."""
    ...

def handed[T: AnyType](value: T):
    """Observe a retained input on an impossible call path without transferring its ownership."""
    ...

def noclass[T: AnyType]() raises Failure -> T:
    """An uninhabited interface has no legal receiver. Keep the failure convention of an interface call."""
    ...

def report(failure: Failure):
    """Print the uncaught failure text and original source location to standard error, then exit with status one."""
    ...

def unreached() -> Never:
    """Abort only on an edge that shared has proved impossible."""
    ...

def checkedscalar(code: UInt32, place: StaticString) raises Failure -> UInt32:
    """Preserve a valid Unicode scalar. Reject surrogates and values above U+10FFFF at the supplied site."""
    ...
