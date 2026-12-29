from std.memory import bitcast
from max.gpu.host import DeviceContext
from src.device import At
from src.memory import Note, View, Room
from src.shape import NativeGrid, Triple

comptime Words = Pointer[UInt32, MutUntrackedOrigin]


def _positions(data: Words):
    var groups = Triple(2, 2, 2)
    var threads = Triple(4, 2, 2)
    var at = At(NativeGrid(groups, threads, Triple(5, 3, 3)), Note(data))
    if not at.active():
        return
    var index = at.`global`.x + 5 * (at.`global`.y + 3 * at.`global`.z)
    var view = View[UInt32](data.unsafe_offset(2), 45)
    var code = at.group.x * at.grid.threads.x + at.thread.x
    code += 5 * (at.group.y * 2 + at.thread.y)
    code += 15 * (at.group.z * 2 + at.thread.z)
    if index != code:
        at.note.record(3, 1)
    _ = at.cells(view).add(at.index, index + 1, 2)


def _tiles(data: Words):
    var grid = NativeGrid(Triple(2, 1, 1), Triple(32, 1, 1), Triple(64, 1, 1))
    var at = At(grid, Note(data))
    var left = at.shared[UInt32, 32, 1]()
    var right = at.shared[UInt32, 32, 2]()
    var a = at.shared(Room[UInt32](0, 32))
    var b = at.shared(Room[UInt32](128, 32))
    var i = at.thread.x
    left.store(i, at.index, 3)
    right.store(i, at.index + 100, 4)
    a.store(i, at.index + 200, 5)
    b.storeAt(i, at.index + 300)
    at.barrier()
    var n = 31 - i
    var value = left.load(n, 6) + right.load(n, 7) + a.load(n, 8) + b.loadAt(n)
    var output = View[UInt32](data.unsafe_offset(2), 64)
    at.set(output, value, 9)
    at.fence()
    _ = at.cells(View[UInt32](data.unsafe_offset(66), 1)).add(0, 1, 10)


def _updates(data: Words):
    var one = Triple(1, 1, 1)
    var at = At(NativeGrid(one, one, one), Note(data))
    var values = View[UInt32](data.unsafe_offset(2), 13)
    var cell = at.cells(View[UInt32](data.unsafe_offset(20), 1))
    cell.store(0, 4, 1)
    var out = at.cells(values)
    out.store(0, cell.add(0, 3, 2), 2)
    out.store(1, cell.subtract(0, 1, 3), 3)
    out.store(2, cell.min(0, 3, 4), 4)
    out.store(3, cell.max(0, 12, 5), 5)
    out.store(4, cell.`and`(0, 10, 6), 6)
    out.store(5, cell.`or`(0, 3, 7), 7)
    out.store(6, cell.xor(0, 1, 8), 8)
    out.store(7, cell.exchange(0, 9, 9), 9)
    out.store(8, cell.compareExchange(0, 8, 44, 10), 10)
    out.store(9, cell.compareExchange(0, 9, 42, 11), 11)
    out.store(10, cell.load(0, 12), 12)
    var group = at.shared[Int32, 1, 3]()
    group.store(0, -10, 13)
    out.store(11, UInt32(-group.max(0, -2, 14)), 14)
    out.store(12, UInt32(-group.load(0, 15)), 15)


def _empty(data: Words):
    var one = Triple(1, 1, 1)
    var at = At(NativeGrid(one, one, one), Note(data))
    var cells = at.cells(View[UInt32](data.unsafe_offset(2), 0))
    data[unsafe_offset=3] = cells.load(0, 49)
    cells.store(0, 6, 50)


def _bounds(data: Words):
    var threads = Triple(32, 1, 1)
    var at = At(NativeGrid(Triple(1, 1, 1), threads, threads), Note(data))
    var view = View[UInt32](data.unsafe_offset(2), 1)
    var cells = at.cells(view)
    if at.index == 0:
        data[unsafe_offset=3] = cells.load(1, 45)
        cells.store(1, 99, 46)
        data[unsafe_offset=4] = cells.exchange(UInt32.max, 9, 47)
        at.set(View[UInt32](data, 0), 1, 48)
    at.barrier()
    if at.index == 31:
        data[unsafe_offset=5] = at.read(view)[0]


@fieldwise_init
struct Record(Movable):
    var x: UInt32
    var y: UInt32


def _record(data: Words):
    var one = Triple(1, 1, 1)
    var at = At(NativeGrid(one, one, one), Note(data))
    var view = View[Record](data.unsafe_offset(2).unsafe_bitcast[Record](), 1)
    var pair = Record(47, 911)
    at.set(view, pair, 1)
    var read = at.cells(view).load(0, 2)
    var tile = at.shared[Record, 1, 3]()
    tile.store(0, read, 3)
    at.barrier()
    var again = tile.load(0, 4)
    if again.x != 47 or again.y != 911:
        at.note.record(3, 5)


def _float(data: Words):
    var one = Triple(1, 1, 1)
    var at = At(NativeGrid(one, one, one), Note(data))
    var cell = at.cells(View[Float32](data.unsafe_offset(2).unsafe_bitcast[Float32](), 1))
    var na = bitcast[.float32](UInt32(0x7FC00005))
    var other = bitcast[.float32](UInt32(0x7FC00006))
    cell.store(0, -0.0, 1)
    var a = cell.compareExchange(0, 0.0, 4.0, 2)
    var b = cell.compareExchange(0, -0.0, na, 3)
    var c = cell.compareExchange(0, other, 9.0, 4)
    var d = cell.compareExchange(0, na, 3.0, 5)
    if bitcast[.uint32](a) != 0x80000000 or bitcast[.uint32](b) != 0x80000000:
        at.note.record(3, 6)
    if bitcast[.uint32](c) != 0x7FC00005 or bitcast[.uint32](d) != 0x7FC00005 or cell.load(0, 7) != 3:
        at.note.record(3, 8)


def main() raises:
    var ctx = DeviceContext()
    var data = ctx.enqueue_create_buffer[.uint32](67)
    ctx.enqueue_memset(data, 0)
    with data.map_to_host() as initial:
        for i in range(2, 6):
            initial[i] = 7
    ctx.enqueue_function[_empty](data, grid_dim=1, block_dim=1)
    ctx.synchronize()
    with data.map_to_host() as result:
        if result[0] != 1 or result[1] != 49 or result[2] != 7 or result[3] != 0:
            raise Error("empty buffer")
        result[0] = 0
        result[3] = 7
    ctx.enqueue_function[_bounds](data, grid_dim=1, block_dim=32)
    ctx.synchronize()
    with data.map_to_host() as result:
        if result[0] != 1 or result[1] != 45:
            raise Error("first error")
        if result[3] != 0 or result[4] != 0 or result[5] != result[2]:
            raise Error("invalid index")
    ctx.enqueue_memset(data, 0)
    ctx.enqueue_function[_positions](data, grid_dim=(2, 2, 2), block_dim=(4, 2, 2))
    ctx.synchronize()
    with data.map_to_host() as result:
        if result[0] != 0 or result[47] != 0:
            raise Error("padded thread")
        for i in range(45):
            if result[i+2] != UInt32(i + 1):
                raise Error("coordinate")
    ctx.enqueue_function[_tiles](data, grid_dim=2, block_dim=32, shared_mem_bytes=256)
    ctx.synchronize()
    with data.map_to_host() as result:
        if result[0] != 0 or result[66] != 64:
            raise Error("count")
        for i in range(64):
            if result[i+2] != UInt32(600 + 4 * (i // 32 * 32 + 31 - i % 32)):
                raise Error("shared tile")
    ctx.enqueue_function[_updates](data, grid_dim=1, block_dim=1)
    ctx.synchronize()
    with data.map_to_host() as result:
        var expected: List[UInt32] = [4, 7, 6, 3, 12, 8, 11, 10, 9, 9, 42, 10, 2]
        for i in range(len(expected)):
            if result[i+2] != expected[i]:
                raise Error("atomic update")
        if result[0] != 0:
            raise Error("unexpected note")
    ctx.enqueue_function[_record](data, grid_dim=1, block_dim=1)
    if ctx.api() != "metal":
        ctx.enqueue_function[_float](data, grid_dim=1, block_dim=1)
    ctx.synchronize()
    with data.map_to_host() as result:
        if result[0] != 0:
            raise Error("record or floating comparison")
    print("GPU kernel checks passed")
