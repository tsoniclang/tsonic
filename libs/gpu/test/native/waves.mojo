from max.gpu import WARP_SIZE
from max.gpu.host import DeviceContext
from src.device import At, Combine
from src.memory import Note
from src.shape import NativeGrid, Triple


@fieldwise_init
struct Add(Combine):
    comptime T = UInt32

    def call(self, a: UInt32, b: UInt32) -> UInt32:
        return a + b


comptime Words = MutPointer[UInt32, MutUntrackedOrigin]


def _work(data: Words):
    var dims = Triple(7, 11, 1)
    var at = At(NativeGrid(Triple(1, 1, 1), dims, dims), Note(data))
    var i = at.index
    var width = UInt32(WARP_SIZE)
    var lane = i % width
    var start = i - lane
    var count = min(UInt32(77) - start, width)
    var wave = at.wave
    var sum = count * (count - 1) // 2
    var ok = wave.lane == lane and wave.size == width and wave.index == i // width
    var total = wave.sum(lane)
    var previous = wave.scan(lane)
    var smallest = wave.min(i)
    var biggest = wave.max(i)
    var got = wave.join(lane, Add())
    var head = wave.first(i)
    var other = wave.`from`(i, count - lane - 1, 1)
    var votes = wave.votes(lane == count - 1)
    var some = wave.any(lane == 0)
    var every = wave.all(i < 77)
    var bits = wave.`or`(lane & 1)
    var none = wave.`and`(lane & 1)
    var up = wave.up(i, min(lane, UInt32(1)), 2)
    var down = wave.down(i, min(count - lane - 1, UInt32(1)), 3)
    var pair = wave.swap(i, 0, 4)
    ok = ok and total == sum and got == sum and previous == lane * (lane - 1) // 2
    ok = ok and smallest == start and biggest == start + count - 1
    ok = ok and head == start and other == start + count - lane - 1
    ok = ok and votes == UInt64(1) << UInt64(count - 1) and some and every
    ok = ok and bits == 1 and none == 0 and pair == i
    ok = ok and up == max(start + 1, i) - 1 and down == min(i + 1, start + count - 1)
    if lane & 1 == 0:
        var scattered = wave.sum(lane)
        var before = wave.scan(lane)
        var n = (count + 1) // 2
        var k = lane // 2
        ok = ok and scattered == n * (n - 1) and before == k * (k - 1)
    var group = at.sum(i)
    var prefix = at.scan(i)
    var low = at.min(i)
    var high = at.max(i)
    var reverse = at.`from`(i, 76 - i, 5)
    ok = ok and group == 2926 and prefix == i * (i - 1) // 2
    ok = ok and low == 0 and high == 76 and reverse == 76 - i
    data[unsafe_offset=Int(i) + 2] = UInt32(ok)


def _inactive(data: Words):
    var dims = Triple(3, 1, 1)
    var at = At(NativeGrid(Triple(1, 1, 1), dims, dims), Note(data))
    var value = at.wave.`from`(UInt32(1), 3, 7)
    at.barrier()
    data[unsafe_offset=Int(at.index) + 2] = value


def main() raises:
    var ctx = DeviceContext()
    var data = ctx.enqueue_create_buffer[.uint32](79)
    ctx.enqueue_memset(data, 0)
    ctx.enqueue_function[_work](data, grid_dim=1, block_dim=(7, 11, 1))
    ctx.synchronize()
    with data.map_to_host() as result:
        if result[0] != 0:
            raise Error("unexpected collective failure")
        for i in range(77):
            if result[i + 2] != 1:
                raise Error(String("collective at thread ", i))
    ctx.enqueue_function[_inactive](data, grid_dim=1, block_dim=3)
    ctx.synchronize()
    with data.map_to_host() as result:
        if result[0] != 4 or result[1] != 7:
            raise Error("missing inactive lane failure")
        for i in range(3):
            if result[i + 2] != 0:
                raise Error("invalid lane must give zero")
    print("GPU collective checks passed")
