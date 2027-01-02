# The end of a value: of one whose type is a parameter, of a container, and of structures of any depth.

from std.builtin.rebind import downcast
from std.os import abort

from .block import Address, Box, addressof, freeblock, placeat
from .fault import Failure
from .place import Interior, forget, takefrom, takeoption

comptime Raised = Movable & Deinitable


trait Planned(Movable):
    """A type whose end has a moment in the program. `E` is `Never` where no part of it can fail."""

    def release[E: Raised = Never](deinit self) raises E:
        ...


trait Called(Movable):
    """The same for a type whose end can need the executor of the caller, or can contain such a type."""

    def release[E: Raised, C: AnyType](deinit self, caller: C) raises E:
        ...


trait Steps(Movable):
    """A type that can be a part of a structure of any depth. A step ends the part with the number in `releases`."""

    @staticmethod
    def step[C: AnyType](mut releases: Releases[C], caller: C) raises Failure:
        ...


trait Deep:
    comptime isdeep: Bool


def deep[T: AnyType]() -> Bool:
    """Whether a value of the type can have any depth."""
    comptime if conforms_to(T, Deinitable):
        return False
    elif conforms_to(T, Deep):
        return downcast[T, Deep].isdeep
    elif conforms_to(T, Iterable):
        return deep[downcast[T, Iterable].IteratorType[ImmStaticOrigin].Element]()
    else:
        return False


@always_inline
def raised[Source: Raised, //, E: Raised](var error: Source) -> E:
    """The same error as the error type of the caller. An error type of `Never` has no value."""
    comptime if Source == E:
        return rebind_var[E](error^)
    else:
        abort("a defect of the compiler: an end failed that cannot fail")


@always_inline
def end[T: Movable, C: AnyType, //, E: Raised = Never](var value: T, caller: C) raises E:
    """The end of any value. Mojo ends a `Deinitable` one by itself."""
    comptime if conforms_to(T, Deinitable):
        _ = rebind_var[downcast[T, Movable & Deinitable]](value^)
    elif deep[T]():
        var work = Releases[C](value)
        try:
            work.run(caller)
        except error:
            forget(value^)
            raise raised[E](error^)
        forget(value^)
    elif conforms_to(T, Called):
        rebind_var[downcast[T, Called]](value^).release[E](caller)
    else:
        rebind_var[downcast[T, Planned]](value^).release[E]()


# If one of several ends fails, the others still run, and the last error goes on.
__extension List(Called, Steps):
    def release[E: Raised, C: AnyType](deinit self, caller: C) raises E:
        comptime if conforms_to(Self.T, Movable):
            var values = rebind_var[List[downcast[Self.T, Movable]]](self^)
            var pending: Optional[E] = None
            while len(values) > 0:
                var last = values.pop()
                try:
                    end[E](last^, caller)
                except error:
                    pending = error^
            values^.deinit_with(forget[downcast[Self.T, Movable]])
            if pending:
                raise pending.take()

    @staticmethod
    def step[C: AnyType](mut releases: Releases[C], caller: C) raises Failure:
        """The last element first. The part is one more than the number of elements that are left."""
        comptime if conforms_to(Self.T, Movable):
            ref list = placeat[List[downcast[Self.T, Movable]]](releases.at)
            var left = UInt32(len(list)) if releases.part == 0 else releases.part - 1
            if left == 0:
                takefrom(list).deinit_with(forget[downcast[Self.T, Movable]])
                return
            releases.again(left)
            # The saved cursor counts only the unconsumed list prefix.
            releases.end(list[Int(left - 1)], caller)


__extension Array(Called, Steps):
    def release[E: Raised, C: AnyType](deinit self, caller: C) raises E:
        comptime if conforms_to(Self.T, Movable):
            var values = rebind_var[Array[downcast[Self.T, Movable], Self.size]](self^)
            var pending: Optional[E] = None
            for j in range(Self.size):
                try:
                    end[E](takefrom(values[Self.size - 1 - j]), caller)
                except error:
                    pending = error^
            forget(values^)
            if pending:
                raise pending.take()

    @staticmethod
    def step[C: AnyType](mut releases: Releases[C], caller: C) raises Failure:
        """The last element first. The part is one more than the number of elements that are left."""
        comptime if conforms_to(Self.T, Movable):
            ref array = placeat[Array[downcast[Self.T, Movable], Self.size]](releases.at)
            var left = Self.size if releases.part == 0 else Int(releases.part) - 1
            if left == 0:
                return
            releases.again(UInt32(left))
            releases.end(array[left - 1], caller)


__extension Optional(Called, Steps):
    @always_inline
    def release[E: Raised, C: AnyType](deinit self, caller: C) raises E:
        comptime if conforms_to(Self.T, Movable):
            var value = rebind_var[Optional[downcast[Self.T, Movable]]](self^)
            if value:
                end[E](takeoption(value^), caller)
            else:
                value^.deinit_with(forget[downcast[Self.T, Movable]])

    @staticmethod
    def step[C: AnyType](mut releases: Releases[C], caller: C) raises Failure:
        comptime if conforms_to(Self.T, Movable):
            ref place = placeat[Optional[downcast[Self.T, Movable]]](releases.at)
            if place is not None:
                releases.end(place.value(), caller)


__extension Interior(Called, Steps, Deep):
    comptime isdeep: Bool = deep[Self.T]()

    @always_inline
    def release[E: Raised, C: AnyType](deinit self, caller: C) raises E:
        end[E](self^.opencell(), caller)

    @staticmethod
    def step[C: AnyType](mut releases: Releases[C], caller: C) raises Failure:
        releases.end(placeat[Interior[Self.T]](releases.at).value, caller)


__extension Box(Steps, Deep):
    # Only a type that contains itself has a block.
    comptime isdeep: Bool = True

    @staticmethod
    def step[C: AnyType](mut releases: Releases[C], caller: C) raises Failure:
        """The payload completes before its storage is freed."""
        ref box = placeat[Box[Self.T]](releases.at)
        releases.free(addressof(box.block[]))
        releases.end(box.block[], caller)


def _step[T: Movable, C: AnyType](mut releases: Releases[C], caller: C) raises Failure:
    comptime if conforms_to(T, Steps):
        downcast[T, Steps].step[C](releases, caller)
    else:
        end[Failure](takefrom(placeat[T](releases.at)), caller)


def _free[C: AnyType](mut releases: Releases[C], caller: C) raises Failure:
    freeblock(releases.at)


comptime ReleaseStep[C: AnyType] = def(mut Releases[C], C) raises Failure thin -> None


struct ReleaseEntry[C: AnyType](ImplicitlyCopyable, Movable):
    var at: Address
    # The step of the exact type of the place, with all its origins.
    var step: ReleaseStep[Self.C]
    var part: UInt32

    def __init__(out self, at: Address, step: ReleaseStep[Self.C]):
        self.at = at
        self.step = step
        self.part = 0


struct Releases[C: AnyType](Movable):
    """One active step, its pending continuations and the last observed failure."""

    var entries: List[ReleaseEntry[Self.C]]
    var at: Address
    var part: UInt32
    # Keep the active entry in the list until the first continuation replaces it.
    var scheduled: Bool
    var pending: Optional[Failure]

    def __init__[T: Movable](out self, ref place: T):
        self.entries = List[ReleaseEntry[Self.C]]()
        self.at = addressof(place)
        self.part = 0
        self.scheduled = True
        self.pending = None
        self.entries.append(ReleaseEntry[Self.C](self.at, _step[T, Self.C]))

    def _add(mut self, entry: ReleaseEntry[Self.C]):
        if self.scheduled:
            self.entries.append(entry)
        else:
            self.entries[len(self.entries) - 1] = entry
            self.scheduled = True

    def end[T: Movable](mut self, ref place: T, caller: Self.C) raises Failure:
        """A part that can be deep waits on the stack, and every other one ends here."""
        comptime if deep[T]():
            self._add(ReleaseEntry[Self.C](addressof(place), _step[T, Self.C]))
        else:
            end[Failure](takefrom(place), caller)

    def free(mut self, at: Address):
        """Frees a block after everything that the step adds behind this."""
        self._add(ReleaseEntry[Self.C](at, _free[Self.C]))

    @always_inline
    def again(mut self, part: UInt32):
        """Keeps the rest of the active value under the parts that the step adds."""
        debug_assert(not self.scheduled, "queue the rest of this value before its children")
        self.entries[len(self.entries) - 1].part = part
        self.scheduled = True

    def run(mut self, caller: Self.C) raises Failure:
        while len(self.entries) != 0:
            var entry = self.entries[len(self.entries) - 1]
            self.at = entry.at
            self.part = entry.part
            self.scheduled = False
            try:
                entry.step(self, caller)
            except failure:
                self.pending = failure^
            if not self.scheduled:
                _ = self.entries.pop()
        if self.pending is not None:
            raise self.pending.take()
