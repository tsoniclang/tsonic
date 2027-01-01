# LLD. One generic struct ends, reads and copies its values through these functions. The choice by type is made at compile time.
# E is Never where no part of the value can fail. The caller selects it from the joined end requirement of shared.
comptime Raised = Movable & Deinitable

trait Planned(Movable):
    """A type whose end has a moment in the program. Optional, List, Array and Interior delegate to their element operations."""
    def release[E: Raised = Never](deinit self) raises E:
        ...

def raised[Source: Raised, //, E: Raised](var error: Source) -> E:
    """The same error as the error type of the caller. Stops the program if an end fails that cannot fail."""
    ...

def end[T: Movable, //, E: Raised = Never](var value: T) raises E:
    """At compile time select native destruction for Deinitable. Otherwise the type must be Planned and release itself exactly once."""
    ...

__extension Interior(Planned):
    def release[E: Raised = Never](deinit self) raises E:
        """For a non-Deinitable payload, consume the cell once through opencell. End only the transferred occupant with E, including when it fails."""
        ...

def endmaybe[T: Movable, //, E: Raised = Never](var value: Optional[T]) raises E:
    """Only a present element needs an end. Consume the container in either case."""
    ...

def endlist[T: Movable, //, E: Raised = Never](var values: List[T]) raises E:
    """From the last element to the first. All ends run, and the last error goes on."""
    ...

def endarray[T: Movable, count: Int, //, E: Raised = Never](var values: Array[T, count]) raises E:
    """End natively when possible. Otherwise take elements in reverse order, run every end and propagate the last failure after the vacant array is forgotten."""
    ...

# A text is read as StringSpan, a trivial value by itself, any other value by a pointer.
comptime ReadOf[T: Movable, o: ImmOrigin]: ImplicitlyCopyable & Deinitable

def lendany[T: Movable, //, o: ImmOrigin](ref[o] value: T) -> ReadOf[T, o]:
    """The origin of the place stays in the loan."""
    ...

def copyany[T: Movable, o: ImmOrigin](loan: ReadOf[T, o]) -> T:
    """Only for a copy that the source asks for. Requires Copyable at the caller."""
    ...

def sameany[T: Movable, a: ImmOrigin, b: ImmOrigin](left: ReadOf[T, a], right: ReadOf[T, b]) -> Bool:
    """Compare text by its spans or a trivial Equatable value by value. Reject all other cases at compile time."""
    ...
