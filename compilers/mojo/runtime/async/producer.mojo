from .block import Address, placeat
from .fault import Failure
from .frame import Base, Keep, Step, Stepped, endsequence, makeframe, nextitem, stepends, stepitem, takeitem
from .place import Read


trait Producer(Movable):
    """A native source. Close consumes it even if no item was requested."""

    comptime Item: Deinitable & Movable

    def next(mut self) raises Failure -> Optional[Self.Item]:
        ...

    def close(deinit self, started: Bool) raises Failure:
        ...


@fieldwise_init
struct Prefix[T: Movable](Movable):
    var base: Base[Self.T]
    var run: def(Address, Bool) raises Failure thin -> Optional[Address]


struct Source[S: Producer](Stepped):
    var prefix: Prefix[Self.S.Item]
    var input: Keep[Self.S]

    def __init__(out self, var source: Self.S):
        self.prefix = Prefix[Self.S.Item](Base[Self.S.Item](), drive[Self.S])
        self.input = Keep[Self.S]()
        self.input.fill(source^)

    def step(mut self) raises Failure -> Step:
        if not self.prefix.base.head.closing:
            self.prefix.base.head.state = 1
            try:
                var item = self.input.at().next()
                if item:
                    self.prefix.base.value.fill(item.take())
                    return stepitem
            except failure:
                self.input.take().close(True)
                raise failure^
        self.input.take().close(self.prefix.base.head.state != 0)
        return stepends


def drive[S: Producer](at: Address, closing: Bool) raises Failure -> Optional[Address]:
    if closing:
        endsequence[Source[S]](at)
        return None
    return nextitem[Source[S]](at)


struct NativeSequence[T: Deinitable & Movable](Movable, not Deinitable else "a native source must be handed off"):
    var at: Address

    def __init__[S: Producer](out self, var source: S):
        comptime assert S.Item == Self.T, "the native producer must yield the declared item type"
        self.at = makeframe(Source[S](source^), UInt32(0xffff_ffff))

    def leave(deinit self) -> Address:
        return self.at


def nextnative[T: Movable](at: Address) raises Failure -> Optional[Address]:
    # Every source begins with this prefix. The typed step owns the whole frame.
    var run = placeat[Prefix[T]](at).run
    return run(at, False)


def endnative[T: Movable](at: Address) raises Failure:
    var run = placeat[Prefix[T]](at).run
    _ = run(at, True)


# A handle that reaches a consuming loop without a unique maker.
trait Walking(Movable):
    comptime T: Movable
    comptime Executor: AnyType

    def __init__(out self, at: Address):
        ...

    def next(deinit self, loop: Self.Executor) raises Failure -> Optional[Address]:
        ...

    def release(deinit self, loop: Self.Executor) raises Failure:
        ...

    def consume[Visit: def(Self.Executor, var Self.T) -> Bool](
        deinit self, loop: Self.Executor, visit: Visit, mut stopped: Bool,
    ) raises Failure:
        ...


comptime VisitorContext = Pointer[NoneType, Read]


def deliver[E: AnyType, T: Movable, F: def(E, var T) -> Bool](
    at: VisitorContext, loop: E, var item: T,
) -> Bool:
    # Only walk takes this address. Its immutable input outlives consume.
    ref visit = at.unsafe_bitcast[F]()[]
    return visit(loop, item^)


def dispatch[S: Walking, origin: ImmOrigin](
    var source: S, loop: S.Executor, at: Pointer[NoneType, origin],
    send: def(VisitorContext, S.Executor, var S.T) thin -> Bool, mut stopped: Bool,
) raises Failure:
    def visit(current: S.Executor, var item: S.T) {imm at, imm send} -> Bool:
        return send(at, current, item^)

    source^.consume(loop, visit, stopped)


@always_inline
def walk[S: Walking, F: def(S.Executor, var S.T) -> Bool](
    var source: S, loop: S.Executor, visit: F, mut stopped: Bool,
) raises Failure:
    var at = Pointer(to=visit).unsafe_bitcast[NoneType]()
    dispatch(source^, loop, at, deliver[S.Executor, S.T, F], stopped)


def requests[S: Walking, F: def(S.Executor, var S.T) -> Bool](
    var source: S, loop: S.Executor, visit: F, mut stopped: Bool,
) raises Failure:
    # A native or already started handle has only the request protocol.
    while True:
        var result = source^.next(loop)
        if not result:
            return
        var at = result.take()
        source = S(at)
        var item = takeitem[S.T](at)
        if not visit(loop, item^):
            stopped = True
            source^.release(loop)
            return
