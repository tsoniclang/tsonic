from .block import Address, placeat
from .fault import Failure
from .frame import Base, Keep, Step, Stepped, endsequence, makeframe, nextitem, stepends, stepitem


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
