# Interior is declared with its only private conversion in place.
from .place import Change, Interior

def accesscell[T: Movable](ref cell: Interior[T]) -> Pointer[T, Change]:
    """Only caller of _lendinterior. The raw author excludes conflicting grants until the last access. Exclusive and read loans use lendmut and lend respectively."""
    ...
