from std.ffi import _Global
from std.os import abort
from tsonic_runtime.block import Address, Block, placeat
from tsonic_runtime.fault import Failure
from tsonic_runtime.frame import Keep


trait Get(Movable):
    def invoke(self) raises Failure -> Int32:
        ...


trait OwnedGet(Get):
    def end(deinit self) raises Failure:
        ...


def apply[F: Get, //](f: F) raises Failure -> Int32:
    return f.invoke()


trait Transform(Movable):
    def end(deinit self) raises Failure:
        ...

    def invoke(self, value: String) raises Failure -> String:
        ...


trait Tick(Movable):
    def invoke(self) raises Failure:
        ...


def twice[F: Tick, //](f: F):
    try:
        f.invoke()
        f.invoke()
    except failure:
        abort(failure.text)


def invoke[F: OwnedGet, //](var f: F) raises Failure -> Int32:
    try:
        return f.invoke()
    finally:
        f^.end()


def transform[F: Transform, //](values: Span[String, _], var f: F) raises Failure -> List[String]:
    var output = List[String]()
    try:
        for value in values:
            output.append(f.invoke(value))
    finally:
        f^.end()
    return output^


@fieldwise_init
struct Saved(Movable):
    var owner: Block
    var consume: def(Address, Bool) raises Failure thin -> Int32


def _emptySaved() -> Optional[Saved]:
    return None


comptime _Saved = _Global["tsonic.test.boundary.saved", _emptySaved]


def _consume[F: OwnedGet](at: Address, call: Bool) raises Failure -> Int32:
    var f = placeat[Keep[F]](at).take()
    if call:
        return invoke(f^)
    f^.end()
    return 0


def _takeSaved() -> Optional[Saved]:
    try:
        ref saved = _Saved.get_or_create_ptr()[]
        if saved:
            return saved.take()
        return None
    except error:
        abort(String(error))


def releaseSaved() raises Failure:
    var previous = _takeSaved()
    if previous:
        var saved = previous.take()
        try:
            _ = saved.consume(saved.owner.at, False)
        finally:
            _ = saved^


def keep[F: OwnedGet, //](var f: F):
    try:
        releaseSaved()
    except failure:
        abort(failure.text)
    try:
        var value = Keep[F]()
        value.fill(f^)
        _Saved.get_or_create_ptr()[] = Saved(Block(value^), _consume[F])
    except error:
        abort(String(error))


def callKept() raises Failure -> Int32:
    var previous = _takeSaved()
    if not previous:
        raise Failure("No saved callback", "callKept")
    var saved = previous.take()
    try:
        return saved.consume(saved.owner.at, True)
    finally:
        _ = saved^
