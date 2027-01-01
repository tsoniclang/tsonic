# The caller of clear holds the list exclusively. Only elements with a planned end use this path.
def drainlist[T: Movable](mut list: List[T]) -> List[T]:
    """Replace the whole list with an empty list of the same capacity. The caller owns and ends all old elements even when one end fails."""
    ...
