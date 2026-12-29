# The program thread has one hook for each of two events. A library owns the listeners.
from std.os import abort
from std.sys import exit

from .block import Address
from .callback import Callback, Called
from .fault import Failure, report
from .loop import Loop
from .frame import settle


trait Ending(Callback):
    def call(self, mut loop: Loop, before: Bool, code: Int32) raises Failure:
        """The phase before exit, or the exit itself."""
        ...


trait Uncaught(Callback):
    def call(self, mut loop: Loop, failure: Failure, task: Bool) raises Failure -> Bool:
        """True when the library accepted the error."""
        ...


comptime EndCall = Called[def(Address, mut Loop, Bool, Int32) raises Failure thin -> None]
comptime ErrorCall = Called[def(Address, mut Loop, Failure, Bool) raises Failure thin -> Bool]


struct Events(Movable):
    var ending: Optional[EndCall]
    var uncaught: Optional[ErrorCall]
    var exiting: Bool

    def __init__(out self):
        self.ending = None
        self.uncaught = None
        self.exiting = False


def notify[H: Ending](at: Address, mut loop: Loop, before: Bool, code: Int32) raises Failure:
    # Registration pairs this address with the notifier for H.
    at.unsafe_bitcast[H]()[].call(loop, before, code)


def offer[H: Uncaught](at: Address, mut loop: Loop, failure: Failure, task: Bool) raises Failure -> Bool:
    # The failure hook retains its registered H through the call.
    return at.unsafe_bitcast[H]()[].call(loop, failure, task)


def onending[H: Ending](mut loop: Loop, var hook: H):
    if not loop.events:
        loop.events = Events()
    if loop.events.value().ending:
        abort("a second hook for program end")
    loop.events.value().ending = EndCall(hook^, notify[H])


def onuncaught[H: Uncaught](mut loop: Loop, var hook: H):
    if not loop.events:
        loop.events = Events()
    if loop.events.value().uncaught:
        abort("a second hook for uncaught errors")
    loop.events.value().uncaught = ErrorCall(hook^, offer[H])


def unhandled(mut loop: Loop, var failure: Failure, task: Bool = True) raises Failure:
    """The source has no receiver. Propagate a refusal or a listener error only once."""
    if not failure.offered and loop.events and loop.events.value().uncaught:
        var call = loop.events.value().uncaught.value().call
        var at = loop.events.value().uncaught.value().at
        failure.offered = True
        try:
            if call(at, loop, failure, task):
                return
        except replacement:
            loop.shutting = True
            replacement.offered = True
            raise replacement^
    failure.offered = True
    loop.shutting = True
    raise failure^


def enderror(mut loop: Loop, var previous: Optional[Failure], var failure: Failure) -> Optional[Failure]:
    """Only an unaccepted error supersedes an earlier refusal."""
    try:
        unhandled(loop, failure^, False)
    except refused:
        return refused^
    return previous^


def phase(mut loop: Loop, before: Bool, failed: Bool) raises Failure:
    if not loop.events or not loop.events.value().ending:
        return
    var call = loop.events.value().ending.value().call
    var at = loop.events.value().ending.value().at
    var code = loop.status.value() if loop.status else Int32(1 if failed else 0)
    loop.events.value().exiting = not before
    call(at, loop, before, code)


def ending(mut loop: Loop, var previous: Optional[Failure]) -> Optional[Failure]:
    if previous:
        previous = enderror(loop, None, previous.take())
    previous = settle(loop, previous^)
    if not previous:
        try:
            phase(loop, True, False)
        except failure:
            previous = enderror(loop, previous^, failure^)
        previous = settle(loop, previous^)
    try:
        phase(loop, False, Bool(previous))
    except failure:
        previous = enderror(loop, previous^, failure^)
    return settle(loop, previous^)


def exitnow(mut loop: Loop, code: Int32) -> Never:
    """Direct exit skips the earlier phase and release. An exit inside exit does not recurse."""
    if not loop.events or loop.events.value().exiting:
        exit(code)
    loop.status = code
    try:
        phase(loop, False, False)
    except failure:
        report(failure)
    exit(loop.status.value() if loop.status else Int32(0))


def releasehooks(mut loop: Loop, var previous: Optional[Failure]) -> Optional[Failure]:
    """Detach before ending. New handlers created by an end are drained by the outer loop."""
    var hooks = loop.events.take()
    if hooks.uncaught:
        var hook = hooks.uncaught.take()
        try:
            hook.finish(hook.at, loop)
        except failure:
            previous = enderror(loop, previous^, failure^)
    if hooks.ending:
        var hook = hooks.ending.take()
        try:
            hook.finish(hook.at, loop)
        except failure:
            previous = enderror(loop, previous^, failure^)
    return previous^
