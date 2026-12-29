# Results that native code gives later.

from std.memory.alloc import unsafe_alloc

from .block import Address
from .fault import Failure
from .inbox import InboxShare, Letter, Raw, Token
from .loop import Loop, waitssender, waitssignal


trait Work(Deinitable, Movable):
    """Work that blocks. It runs on another thread, so it and its result must be values that can change their thread."""

    comptime Result: Deinitable & Movable

    def run(deinit self) raises -> Self.Result:
        ...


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


def dropoutcome[T: Deinitable & Movable](body: Raw):
    # An undelivered letter owns the initialized outcome of T.
    var outcome = body.unsafe_bitcast[Outcome[T]]()
    outcome.unsafe_deinit_pointee()
    outcome.unsafe_free()


struct Sender[T: Deinitable & Movable](Movable):
    """Gives one result or one error to a wait, on any thread."""

    var inbox: InboxShare
    var to: Token

    def __init__(out self, inbox: InboxShare, to: Token):
        self.inbox = InboxShare(other=inbox)
        self.to = to

    def __deinit__(deinit self):
        post(self.inbox, self.to, Outcome[Self.T](error="The operation ended without a result"))

    def send(deinit self, var value: Self.T):
        post(self.inbox, self.to, Outcome[Self.T](value^))

    def fail(deinit self, var text: String):
        post(self.inbox, self.to, Outcome[Self.T](error=text^))


def post[T: Deinitable & Movable](inbox: InboxShare, to: Token, var outcome: Outcome[T]):
    # The letter carries the matching drop function with the erased payload.
    var body = unsafe_alloc[Outcome[T]](1)
    body.unsafe_write(outcome^)
    inbox.post(Letter(to, body.unsafe_bitcast[NoneType](), dropoutcome[T]))


struct Pending[T: Deinitable & Movable](Movable, not Deinitable else "take or close the pending result"):
    """A result that comes later, or one that is there already."""

    # The result if it is known before the end of the wait, as for a wait that ends with a sign.
    var value: Optional[Held[Self.T]]
    # Nothing without a wait.
    var token: Optional[Token]

    def __init__(out self, var value: Self.T):
        self.value = Held(value^)
        self.token = None

    def __init__(out self, var value: Self.T, token: Token):
        self.value = Held(value^)
        self.token = token

    def __init__(out self, mut loop: Loop):
        self.value = None
        self.token = loop.begin(waitssender)

    def sender(self, loop: Loop) -> Sender[Self.T]:
        """Exactly one for each result."""
        return Sender[Self.T](loop.outside.value().inbox, self.token.value())

    def ready(self, loop: Loop) -> Bool:
        return not self.token or loop.places[Int(self.token.value().slot)].arrived

    def wait(self, mut loop: Loop, waiter: Address):
        """Says what goes on when the result is there."""
        loop.places[Int(self.token.value().slot)].waiter = waiter

    def take(deinit self, mut loop: Loop, place: StaticString) raises Failure -> Self.T:
        """The result, once it is there. An error has the place of the one who waits."""
        if not self.token:
            return self.value.take().open()
        var letter = loop.places[Int(self.token.value().slot)].letter.take()
        loop.leave(self.token.value())
        if letter.rearmfailed:
            raise Failure("The descriptor is not open", place)
        var body = letter^.open()
        if not body:
            return self.value.take().open()
        # Delivery transfers the outcome once before freeing its storage.
        var at = body.value().unsafe_bitcast[Outcome[Self.T]]()
        var outcome = at.unsafe_take_pointee()
        at.unsafe_free()
        return outcome^.open(place)

    def close(deinit self, mut loop: Loop):
        """Ends the wait. What arrives later is released."""
        if self.token:
            loop.leave(self.token.value())


struct Signal(ImplicitlyCopyable, Movable):
    """A wait that the same thread ends, without a value."""

    var token: Token

    def __init__(out self, mut loop: Loop):
        self.token = loop.begin(waitssignal)

    def pending(self) -> Pending[NoneType]:
        """Exactly one for each signal."""
        return Pending[NoneType](NoneType(), self.token)

    def wake(self, mut loop: Loop):
        """Ends the wait. Nothing goes on inside of this call, and a second one does nothing."""
        loop.wake(self.token)
