from max.gpu.host import DeviceEvent, HostBuffer
from max.gpu.host.device_graph import DeviceGraph, DeviceGraphBuilder
from std.memory import ArcPointer
from std.sys import is_nvidia_gpu, llvm_intrinsic
from tsonic_runtime.fault import Failure
from tsonic_runtime.inbox import Lock
from .gpu_memory import NativeQueue, Snapshot, Retained, Recording


def recording(queue: NativeQueue) -> Bool:
    return Bool(queue.state[].recording)


@fieldwise_init
struct _Wait(Movable):
    var mutex: Lock
    var event: Optional[DeviceEvent]
    var complete: Bool


def _synchronize(cell: ArcPointer[_Wait]) raises:
    cell[].mutex.enter()
    try:
        if cell[].event and not cell[].complete:
            cell[].event.value().synchronize()
            cell[].complete = True
    finally:
        cell[].mutex.leave()


@fieldwise_init
struct _Point(Movable):
    var queue: NativeQueue
    var event: DeviceEvent
    var number: UInt64
    var stamp: Optional[HostBuffer[DType.uint64]]
    var wait: ArcPointer[_Wait]

    def __deinit__(deinit self):
        # A worker may still hold the cell. Release both event handles on the owner.
        self.wait[].mutex.enter()
        self.wait[].event = None
        self.wait[].mutex.leave()


@fieldwise_init
struct Point(ImplicitlyCopyable, Identifiable):
    var point: ArcPointer[_Point]

    def __is__(self, other: Self) -> Bool:
        return self.point is other.point


def _timestamp(queue: NativeQueue) raises -> Optional[HostBuffer[DType.uint64]]:
    var ctx = queue.ctx()
    var clock = ctx.enqueue_create_buffer[.uint64](1)
    var result = ctx.enqueue_create_host_buffer[.uint64](1)
    queue.state[].issued.stamps.append(result)
    queue.state[].issued.clocks.append(clock)
    var address = clock.unsafe_ptr()
    def stamp() {var}:
        comptime if is_nvidia_gpu():
            address[] = llvm_intrinsic["llvm.nvvm.read.ptx.sreg.globaltimer", UInt64, has_side_effect=True]()
    ctx.enqueue_closure(stamp, grid_dim=1, block_dim=1)
    ctx.enqueue_copy(result, clock)
    return result


def checkpoint(queue: NativeQueue, timed: Bool) raises -> Point:
    var stamp: Optional[HostBuffer[DType.uint64]] = None
    if recording(queue):
        raise Error("A GPU recording cannot contain a mark")
    if timed:
        stamp = _timestamp(queue)
    var event = queue.state[].checkpoint()
    var wait = ArcPointer(_Wait(Lock(), Optional(event), False))
    return Point(ArcPointer(_Point(queue, event, queue.state[].number, stamp, wait)))


def depend(queue: NativeQueue, point: Point) raises:
    queue.ctx().stream().enqueue_wait_for(point.point[].event)


@fieldwise_init
struct Entries(Movable):
    var point: Point
    var snapshots: List[Snapshot]
    var places: Dict[UInt32, String]
    var stamp: Optional[HostBuffer[DType.uint64]]
    var ready: Bool

    def __deinit__(deinit self):
        if not self.ready:
            try:
                _synchronize(self.point.point[].wait)
            except:
                pass


@fieldwise_init
struct Pending(Movable):
    var cell: ArcPointer[_Wait]


@fieldwise_init
struct Completion(Movable):
    var cell: ArcPointer[_Wait]


def claim(point: Point) raises -> Entries:
    ref at = point.point[]
    var places = at.queue.state[].places.copy()
    var snapshots = at.queue.state[].collect(at.number)
    return Entries(point, snapshots^, places^, at.stamp, False)


def waitOf(entries: Entries) -> Pending:
    return Pending(entries.point.point[].wait)


def synchronize(var work: Pending) raises -> Completion:
    _synchronize(work.cell)
    return Completion(work.cell)


@fieldwise_init
struct Observation(Movable):
    var code: UInt32
    var place: String
    var stamp: Optional[UInt64]


def inspect(var entries: Entries, var completed: Completion) raises -> Observation:
    if not (entries.point.point[].wait is completed.cell):
        raise Error("GPU completion does not belong to this claim")
    entries.ready = True
    var stamp: Optional[UInt64] = None
    if entries.stamp:
        stamp = entries.stamp.value()[0]
    for i in range(len(entries.snapshots)):
        ref entry = entries.snapshots[i]
        if not entry.slot:
            continue
        ref slot = entry.slot.value()
        var code = slot[0]
        if code:
            var place = entries.places.get(slot[1], String())
            return Observation(code, place^, stamp)
    return Observation(0, String(), stamp)


trait Recorder(Movable):
    def invoke(self) raises Failure:
        ...


@fieldwise_init
struct Graph(ImplicitlyCopyable, Identifiable):
    var home: NativeQueue
    var value: ArcPointer[Recording]

    def __is__(self, other: Self) -> Bool:
        return self.value is other.value


def capture[F: Recorder, //](queue: NativeQueue, commands: F) raises Failure -> Graph:
    if queue.state[].recording:
        raise Failure("Nested GPU recording", "gpu:core")
    var failure: Optional[Failure] = None
    def build[o: ImmOrigin](mut builder: DeviceGraphBuilder[o]) raises {mut failure, imm queue, imm commands}:
        queue.state[].recording = builder.recording_context()
        try:
            commands.invoke()
        except problem:
            failure = problem^
            raise Error("GPU recording failed")
        finally:
            queue.state[].recording = None
    try:
        var graph = DeviceGraph.create(queue.ctx(), build)
        var retained = Retained()
        swap(queue.state[].retained, retained)
        return Graph(queue, ArcPointer(Recording(graph^, retained^)))
    except problem:
        queue.state[].retained = Retained()
        if failure:
            raise failure.take()
        raise Failure(String(problem), "gpu:core")


def graphHome(graph: Graph) -> NativeQueue:
    return graph.home


def replayGraph(graph: Graph) raises:
    graph.home.state[].issued.replays.append(graph.value)
    graph.home.state[].dirty = True
    graph.value[].graph.replay()


def transferFaults(target: NativeQueue, source: NativeQueue) raises:
    target.ctx().enqueue_copy_no_cross_stream_sync(target.state[].slot, source.state[].slot)
    target.state[].dirty = True
    for key in source.state[].places:
        target.state[].places[key] = source.state[].places[key]


def clearFaults(queue: NativeQueue) raises:
    queue.ctx().enqueue_memset(queue.state[].slot, 0)
    queue.state[].dirty = False


def pointDevice(point: Point) -> UInt32:
    return point.point[].queue.state[].limits.device


def pointTimed(point: Point) -> Bool:
    return Bool(point.point[].stamp)


def faultCode(result: Observation) -> UInt32:
    return result.code


def faultPlace(result: Observation) -> String:
    return result.place.copy()


def observedTime(result: Observation) -> Optional[UInt64]:
    return result.stamp
