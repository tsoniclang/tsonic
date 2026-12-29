from std.memory import ArcPointer


@fieldwise_init
struct HostBuffer[d: DType](ImplicitlyCopyable):
    var word: ArcPointer[Int]


@fieldwise_init
struct DeviceBuffer[d: DType](ImplicitlyCopyable):
    var word: Int


@fieldwise_init
struct Recording(Movable):
    var identifier: Int


@fieldwise_init
struct DeviceEvent(ImplicitlyCopyable):
    var ordinal: Int


@fieldwise_init
struct Context(ImplicitlyCopyable):
    var fail: ArcPointer[Int]
    var drains: ArcPointer[Int]

    def enqueue_create_host_buffer[d: DType](self, size: Int) -> HostBuffer[d]:
        return HostBuffer[d](ArcPointer(-1))

    def enqueue_copy(self, dest: HostBuffer[DType.uint32], src: ArcPointer[Int]) raises:
        if self.fail[] == 1:
            raise Error("copy")
        dest.word[] = src[]

    def enqueue_memset(self, src: ArcPointer[Int], value: Int) raises:
        if self.fail[] == 2:
            raise Error("reset")
        src[] = value

    def synchronize(self) raises:
        self.drains[] += 1

    def create_event(self) -> DeviceEvent:
        return DeviceEvent(1)

    def stream(self) -> Context:
        return self

    def record_event(self, event: DeviceEvent) raises:
        if self.fail[] == 3:
            raise Error("record")


# The runner inserts Issued and Snapshot from gpu_memory.mojo here.
# SNAPSHOTS


@fieldwise_init
struct Stream(Movable):
    var ctx: Context
    var recording: Bool
    var dirty: Bool
    var slot: ArcPointer[Int]
    var issued: Issued
    var number: UInt64
    var pending: List[Snapshot]

    # CHECKPOINT


def check(fault: Int) raises:
    var ctx = Context(ArcPointer(fault), ArcPointer(0))
    var queue = Stream(ctx, False, True, ArcPointer(7), Issued(), 0, [])
    queue.issued.pins.append(HostBuffer[DType.uint8](ArcPointer(21)))
    queue.issued.stamps.append(HostBuffer[DType.uint64](ArcPointer(31)))
    queue.issued.clocks.append(DeviceBuffer[DType.uint64](41))
    queue.issued.replays.append(ArcPointer(Recording(51)))
    var failed = False
    try:
        _ = queue.checkpoint()
    except:
        failed = True
    if not failed:
        raise Error("failure was not injected")
    if fault < 3:
        if not queue.dirty or queue.number != 0 or len(queue.pending) or ctx.drains[] != 1:
            raise Error("published before copy and reset")
        if not queue.issued or len(queue.issued.pins) != 1 or queue.slot[] != 7:
            raise Error("lost a pin or the fault")
    elif queue.dirty or len(queue.pending) != 1 or queue.number != 1:
        raise Error("lost a submitted snapshot")
    ctx.fail[] = 0
    _ = queue.checkpoint()
    var ordinal = queue.number
    _ = queue.checkpoint()
    if ordinal != 1 or queue.number != 1 or queue.slot[] != 0:
        raise Error("fault duplicated on retry")
    queue.slot[] = 9
    queue.dirty = True
    _ = queue.checkpoint()
    var first = queue.collect(ordinal)
    if len(first) != 1 or first[0].slot.value().word[] != 7:
        raise Error("wrong first fault")
    ref owners = first[0].owners
    if owners.pins[0].word[] != 21 or owners.stamps[0].word[] != 31 or owners.clocks[0].word != 41 or owners.replays[0][].identifier != 51:
        raise Error("lost issued owners")
    if len(queue.collect(ordinal)):
        raise Error("claimed twice")
    var second = queue.collect(queue.number)
    if len(second) != 1 or second[0].slot.value().word[] != 9:
        raise Error("wrong second fault")



def main() raises:
    check(1)
    check(2)
    check(3)
    print("checkpoint checks passed")
