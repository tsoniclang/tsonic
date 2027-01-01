# LLD. One generic struct ends, reads and copies its values through these functions. The choice by type is made at compile time.
# E is Never where no part of the value can fail. The caller selects it from the joined end requirement of shared.
comptime Raised = Movable & Deinitable

trait Ending(Movable):
    """A type whose end depends on its type arguments. List and Optional conform by an extension."""
    @staticmethod
    def works() -> Bool:
        ...
    def release[E: Raised](deinit self) raises E:
        ...

def endworks[T: AnyType]() -> Bool:
    """Whether the end of a value has work in the program."""
    ...

def raised[Source: Raised, //, E: Raised](var error: Source) -> E:
    """The same error as the error type of the caller. Stops the program if an end fails that cannot fail."""
    ...

def end[T: Movable, //, E: Raised = Never](var value: T) raises E:
    """Planned, Failing and Ending release themselves. Any other type ends natively."""
    ...

def endmaybe[T: Movable, //, E: Raised = Never](var value: Optional[T]) raises E:
    ...

def endlist[T: Movable, //, E: Raised = Never](var values: List[T]) raises E:
    """From the last element to the first. All ends run, and the last error goes on."""
    ...

# A text is read as StringSpan, a trivial value by itself, any other value by a pointer.
comptime ReadOf[T: Movable, o: ImmOrigin]: Copyable & Deinitable

def lendany[T: Movable, //, o: ImmOrigin](ref[o] value: T) -> ReadOf[T, o]:
    """The origin of the place stays in the loan."""
    ...

def copyany[T: Movable, o: ImmOrigin](loan: ReadOf[T, o]) -> T:
    """Only for a copy that the source asks for. Requires Copyable at the caller."""
    ...
