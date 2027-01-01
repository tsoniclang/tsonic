# Result transfer is exclusive. Opening and discarding an answer are mutually exclusive.
# Distinguish a present result of NoneType from an empty result slot.
struct Held[T: Movable](Movable, Deinitable where conforms_to(T, Deinitable)):
    var value: Self.T

    def __init__(out self, var value: Self.T):
        """Transfer one value into a present answer."""
        ...

    def open(deinit self) -> Self.T:
        """Consume the wrapper and transfer its value once."""
        ...

# An unclaimed result carries the exact retirement operation for its payload.
@fieldwise_init
struct Returned[T: Movable](Movable):
    var value: Self.T
    var retire: def(var Self.T) thin -> None

    def __deinit__(deinit self):
        """Retire an undelivered payload exactly once."""
        ...

    def open(deinit self) -> Self.T:
        """Hand the result to its consumer and discharge the retirement obligation by transfer."""
        ...

# One successful result, an original checked failure, or a native error awaiting its call site.
struct Outcome[T: Deinitable & Movable](Movable):
    var value: Optional[Held[Self.T]]
    var error: Optional[Failure]
    var native: Bool

    def __init__(out self, var value: Self.T):
        """Initialize just the selected result or error. Only a native text error needs a later location."""
        ...

    def __init__(out self, *, var error: String):
        """Initialize just the selected result or error. Only a native text error needs a later location."""
        ...

    def __init__(out self, *, var failure: Failure):
        """Initialize just the selected result or error. Only a native text error needs a later location."""
        ...

    def open(deinit self, place: StaticString) raises Failure -> Self.T:
        """Transfer a value or raise its single error. Fill in the supplied location for a native text error only."""
        ...

# A checked transfer has a concrete result type with a native end.
trait Transfer(Deinitable, Movable):
    comptime Result: Deinitable & Movable

    def run(deinit self) -> Outcome[Self.Result]:
        """Consume the work once and finish cleanup before publishing the outcome."""
        ...
