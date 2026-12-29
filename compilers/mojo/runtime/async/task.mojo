from .fault import Failure


struct Held[T: Movable](Movable, Deinitable where conforms_to(T, Deinitable)):
    """A value in an `Optional`, also if the value is `NoneType`, which alone would mean that nothing is there."""

    var value: Self.T

    def __init__(out self, var value: Self.T):
        self.value = value^

    def open(deinit self) -> Self.T:
        return self.value^


@fieldwise_init
struct Returned[T: Movable](Movable):
    """An undelivered value with a compiler-supplied end."""

    var value: Self.T
    var retire: def(var Self.T) thin -> None

    def __deinit__(deinit self):
        self.retire(self.value^)

    def open(deinit self) -> Self.T:
        return self.value^


struct Outcome[T: Deinitable & Movable](Movable):
    """The sole result right, including the original failure of a checked job."""

    var value: Optional[Held[Self.T]]
    var error: Optional[Failure]
    var native: Bool

    def __init__(out self, var value: Self.T):
        self.value = Held(value^)
        self.error = None
        self.native = False

    def __init__(out self, *, var error: String):
        self.value = None
        self.error = Failure(error^, "")
        self.native = True

    def __init__(out self, *, var failure: Failure):
        self.value = None
        self.error = failure^
        self.native = False

    def open(deinit self, place: StaticString) raises Failure -> Self.T:
        if self.value:
            return self.value.take().open()
        var failure = self.error.take()
        if self.native:
            failure.place = String(place)
        raise failure^


trait Transfer(Deinitable, Movable):
    """One checked callable. Finish its cleanup before passing the report on."""

    comptime Result: Deinitable & Movable

    def run(deinit self) -> Outcome[Self.Result]:
        ...
