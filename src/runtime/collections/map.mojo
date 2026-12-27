# The map of the language: its entries keep the order in which they were added.

from .fault import Failure, missingkey
from .list import checkedcount
from .block import Releases, addressof
from .place import Around, Planned, exchangeplace, fillplace, forget, takefrom, takeoption

comptime MapKey = Hashable & Equatable & Copyable & Deinitable

# In the table: no entry, and an entry that is gone.
comptime free: Int = -1
comptime gone: Int = -2


def nothingleft[T: AnyType](var value: Optional[T]):
    value^.deinit_assert_empty()


@fieldwise_init
struct _Spot(TrivialRegisterPassable):
    var at: Int
    var entry: Int  # The live row, or free on a miss.


@fieldwise_init
struct _Pending[V: Movable, r: MutOrigin](Movable, not Deinitable else "a pending entry must be installed"):
    """The exclusive map loan keeps this cell stable through the end of the old value."""
    var cell: Pointer[Self.V, Self.r]
    var incoming: Self.V

    @always_inline
    def detach(mut self) -> Self.V:
        return takefrom(self.cell[])

    @always_inline
    def install(deinit self):
        fillplace(self.cell[], self.incoming^)


struct OrderedMap[K: MapKey, V: AnyType](
    Movable where conforms_to(V, Movable),
    Copyable where conforms_to(V, Copyable),
    Deinitable where conforms_to(V, Deinitable) else "a defect of the compiler: a map that is not released",
):
    """Entries in their order, and a table that leads from the hash of a key to its entry. A key that is removed leaves a gap."""

    var keys: List[Optional[Self.K]]
    var values: List[Optional[Self.V]]
    var hashes: List[UInt32]
    # Its length is a power of two, and at least a quarter of it is free.
    var table: List[Int]
    var gaps: Int

    def __init__(out self) where conforms_to(Self.V, Movable):
        self.keys = []
        self.values = []
        self.hashes = []
        self.table = []
        self.gaps = 0

    @always_inline
    def count(self) -> UInt32:
        return UInt32(len(self.keys) - self.gaps)

    def spot(self, key: Self.K, code: UInt32) -> _Spot:
        """The matching slot or the first free slot past any tombstones."""
        if len(self.table) == 0:
            return _Spot(0, free)
        var mask = len(self.table) - 1
        var at = Int(code) & mask
        while True:
            # The mask bounds the probe and only live entries have nonnegative indices.
            var entry = self.table.unsafe_get(at)
            if entry == free:
                return _Spot(at, free)
            if entry >= 0 and self.hashes.unsafe_get(entry) == code:
                if self.keys.unsafe_get(entry).unsafe_value() == key:
                    return _Spot(at, entry)
            at = (at + 1) & mask

    def find(self, key: Self.K) -> Int:
        """The number of the entry, or -1."""
        return self.spot(key, UInt32(hash(key))).entry

    @always_inline
    def first(self) -> Int:
        """The first entry, or -1."""
        return self.following(-1)

    @always_inline
    def following(self, entry: Int) -> Int:
        """The next entry that is not a gap, or -1."""
        var at = entry + 1
        while at < len(self.keys):
            # The cursor starts at zero or after a live entry and stops at the key count.
            if self.keys.unsafe_get(at) is not None:
                return at
            at += 1
        return -1

    @always_inline
    def keyat(ref self, entry: Int) -> ref[Around[origin_of(self).mut]] Self.K:
        # Iteration lends a present key without changing the table.
        return Pointer(to=self.keys.unsafe_get(entry).unsafe_value()).unsafe_origin_cast[Around[origin_of(self).mut]]()[]

    @always_inline
    def valueat(ref self, entry: Int) -> ref[Around[origin_of(self).mut]] Self.V:
        # The live key and its value occupy the same entry.
        return Pointer(to=self.values.unsafe_get(entry).unsafe_value()).unsafe_origin_cast[Around[origin_of(self).mut]]()[]

    def reserve(mut self, count: UInt32) where conforms_to(Self.V, Movable):
        self.keys.reserve(Int(count))
        self.values.reserve(Int(count))
        self.hashes.reserve(Int(count))
        var size = 8
        while size * 3 < Int(count) * 4:
            size *= 2
        if size > len(self.table):
            if self.gaps != 0:
                self.close()
            self.rebuild(size)

    def rebuild(mut self, size: Int) where conforms_to(Self.V, Movable):
        """Fills a new table from consecutive rows."""
        self.table = List[Int](length=size, fill=free)
        for entry in range(len(self.keys)):
            # The hash column has one row per key and the new table has space.
            var at = self._vacant(self.hashes.unsafe_get(entry))
            self.table.unsafe_get(at) = entry

    def _vacant(self, code: UInt32) -> Int:
        var mask = len(self.table) - 1
        var at = Int(code) & mask
        # A rebuilt table has a free slot and the mask bounds every probe.
        while self.table.unsafe_get(at) != free:
            at = (at + 1) & mask
        return at

    def close(mut self) where conforms_to(Self.V, Movable):
        """Moves the entries together."""
        var to = 0
        for entry in range(len(self.keys)):
            # Compaction swaps live rows without shortening the columns during traversal.
            if self.keys.unsafe_get(entry) is None:
                continue
            if to != entry:
                self.keys.swap_elements(to, entry)
                self.values.swap_elements(to, entry)
                self.hashes.swap_elements(to, entry)
            to += 1
        while len(self.keys) > to:
            _ = self.keys.pop()
            nothingleft(self.values.pop())
            _ = self.hashes.pop()
        self.gaps = 0

    def _add(mut self, at: Int, var key: Self.K, code: UInt32, var value: Self.V) where conforms_to(Self.V, Movable):
        """A key that is not in the map."""
        # A removed row still occupies a slot until rebuild closes the gaps.
        var rows = len(self.keys)
        _ = checkedcount(rows - self.gaps + 1)
        var slots = len(self.table)
        var growing = self.gaps == 0 and rows == self.hashes.capacity() and rows * 2 >= slots
        var rebuild = growing or rows == 0xffffffff or (rows + 1) * 4 > slots * 3 or self.gaps * 2 > rows
        if rebuild and self.gaps != 0:
            self.close()
        self.keys.append(key^)
        self.values.append(value^)
        self.hashes.append(code)
        if rebuild:
            var size = max(slots, 8)
            while len(self.keys) * 2 > size:
                size *= 2
            self.rebuild(size)
        else:
            # The columns grew independently of the table. Its free slot is still valid.
            self.table.unsafe_get(at) = rows

    @always_inline
    def prepare(mut self, var key: Self.K, var value: Self.V) -> Optional[_Pending[Self.V, origin_of(self)]] where conforms_to(Self.V, Movable):
        """A miss installs at once. A hit retains the incoming value until install."""
        var code = UInt32(hash(key))
        var slot = self.spot(key, code)
        if slot.entry == free:
            self._add(slot.at, key^, code, value^)
            return None
        # The successful probe selects an initialized value for replacement.
        ref place = self.values.unsafe_get(slot.entry).unsafe_value()
        # The slot is inside this map. The pending update borrows the whole map.
        var cell = Pointer(to=place).unsafe_origin_cast[origin_of(self)]()
        return _Pending[Self.V, origin_of(self)](cell, value^)

    def replace(mut self, var key: Self.K, var value: Self.V) -> Optional[Self.V] where conforms_to(Self.V, Movable):
        """Stores the value, and gives the old one."""
        var staged = self.prepare(key^, value^)
        if staged is None:
            nothingleft(staged^)
            return None
        var update = takeoption(staged^)
        var old = update.detach()
        update^.install()
        return old^

    def take(mut self, key: Self.K) -> Optional[Self.V] where conforms_to(Self.V, Movable):
        """Removes the key, and gives its value."""
        var slot = self.spot(key, UInt32(hash(key)))
        if slot.entry == free:
            return None
        # The live row is removed from the index before its payload moves.
        var entry = slot.entry
        self.table.unsafe_get(slot.at) = gone
        self.keys.unsafe_get(entry) = None
        self.gaps += 1
        return self.values.unsafe_get(entry).unsafe_take()

    def last(mut self) -> Optional[Self.V] where conforms_to(Self.V, Movable):
        """The caller has finished the previous value. End its key before taking the next value."""
        if len(self.keys) > len(self.values):
            _ = self.keys.pop()
        while len(self.values) > 0:
            var value = self.values.pop()
            _ = self.hashes.pop()
            if value is not None:
                return value^
            _ = self.keys.pop()
            nothingleft(value^)
        return None

    def empty(mut self):
        """Every entry is gone. The memory stays."""
        for at in range(len(self.table)):
            self.table[at] = free
        self.gaps = 0

    def leave(deinit self) where conforms_to(Self.V, Movable):
        """The end of a map whose values were released in their places."""
        self.values^.deinit_with(forget[Optional[Self.V]])

    def spent(deinit self) where conforms_to(Self.V, Movable):
        """The end of a map without entries."""
        self.values^.deinit_with(nothingleft[Self.V])


@always_inline
def needentry(entry: Int, place: StaticString) raises Failure -> Int:
    if entry < 0:
        raise missingkey(place)
    return entry


def getcopy[K: MapKey, V: Copyable](map: OrderedMap[K, V], key: K) -> Optional[V]:
    var entry = map.find(key)
    if entry < 0:
        return None
    return map.valueat(entry).copy()


def putentry[K: MapKey, V: Movable & Deinitable](mut map: OrderedMap[K, V], var key: K, var value: V):
    _ = map.replace(key^, value^)


def putplanned[K: MapKey, V: Planned](mut map: OrderedMap[K, V], var key: K, var value: V) raises V.Error:
    var staged = map.prepare(key^, value^)
    if staged is None:
        nothingleft(staged^)
        return
    var update = takeoption(staged^)
    try:
        update.detach().release()
    finally:
        update^.install()


def drainmap[K: MapKey, V: Movable](ref map: OrderedMap[K, V]) -> OrderedMap[K, V]:
    """Keep room for a refill while the release loop owns the detached entries."""
    var empty = OrderedMap[K, V]()
    empty.keys.reserve(map.keys.capacity())
    empty.values.reserve(map.values.capacity())
    empty.hashes.reserve(map.hashes.capacity())
    empty.table = List[Int](length=len(map.table), fill=free)
    return exchangeplace(map, empty^)


def stepmap[K: MapKey, V: Movable](ref map: OrderedMap[K, V], mut releases: Releases, step: UInt32):
    """The last entry first. The part is one more than the number of entries that are left."""
    var left = len(map.keys) if releases.part == 0 else Int(releases.part) - 1
    if releases.part != 0:
        # The child has ended on either route. Its key still occupies this row.
        _ = exchangeplace(map.keys.unsafe_get(left), Optional[K](None))
    # The release cursor skips holes and visits each live row once.
    while left > 0 and map.keys.unsafe_get(left - 1) is None:
        left -= 1
    if left == 0:
        forgetmap(map)
        return
    releases.again(UInt32(left))
    releases.into(addressof(map.values.unsafe_get(left - 1).unsafe_value()), step)


def forgetmap[K: MapKey, V: Movable](ref map: OrderedMap[K, V]):
    """The end of a map whose values are gone."""
    takefrom(map).leave()


def clearentries[K: MapKey, V: Movable & Deinitable](mut map: OrderedMap[K, V]):
    while map.last() is not None:
        pass
    map.empty()


def clearmap[K: MapKey, V: Planned](mut map: OrderedMap[K, V]) raises V.Error:
    """From the last entry to the first."""
    var pending: Optional[V.Error] = None
    while True:
        var value = map.last()
        if value is None:
            nothingleft(value^)
            break
        var inside = value.take()
        nothingleft(value^)
        try:
            inside^.release()
        except error:
            pending = error^
    map.empty()
    if pending:
        raise pending.take()


def releasemap[K: MapKey, V: Planned](var map: OrderedMap[K, V]) raises V.Error:
    try:
        clearmap(map)
    finally:
        map^.spent()


struct Present(ImplicitlyCopyable, TrivialRegisterPassable):
    """The value of every entry of a set. It has no size."""

    @always_inline
    def __init__(out self):
        pass


def includekey[K: MapKey](mut set: OrderedMap[K, Present], var key: K) -> Bool:
    """Whether the key is new."""
    var code = UInt32(hash(key))
    var slot = set.spot(key, code)
    if slot.entry != free:
        return False
    set._add(slot.at, key^, code, Present())
    return True


def excludekey[K: MapKey](mut set: OrderedMap[K, Present], key: K) -> Bool:
    """Whether the key was there."""
    return set.take(key) is not None
