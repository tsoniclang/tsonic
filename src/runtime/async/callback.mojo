from .block import Address, freeblock, makeblock
from .fault import Failure
from .loop import Loop


trait Callback(Movable):
    """A native package refines this trait with the signature it calls."""

    def end(deinit self, mut loop: Loop) raises Failure:
        """Consumes the function after its last call or when detached."""
        ...


struct Called[Action: Deinitable & Movable](Movable):
    """One callback with an erased receiver. Invoke with its own address and finish once."""

    var at: Address
    var finish: def(Address, mut Loop) raises Failure thin -> None
    var call: Self.Action

    def __init__[H: Callback](out self, var handler: H, var action: Self.Action):
        # The handler and its typed end function travel together.
        self.at = makeblock(handler^).unsafe_bitcast[NoneType]()
        self.finish = ended[H]
        self.call = action^


def ended[H: Callback](at: Address, mut loop: Loop) raises Failure:
    # The final call consumes the registered handler once.
    var pointer = at.unsafe_bitcast[H]()
    var handler = pointer.unsafe_take_pointee()
    freeblock(pointer)
    handler^.end(loop)
