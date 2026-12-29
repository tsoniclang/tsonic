from max.gpu.host import DeviceContext, DeviceEvent, HostBuffer
from max.gpu.host.device_graph import DeviceGraph, DeviceGraphBuilder
from std.memory import ArcPointer
from std.sys import is_nvidia_gpu, llvm_intrinsic
from tsonic_runtime.callback import Callback
from tsonic_runtime.fault import Failure
from tsonic_runtime.loop import Loop
from tsonic_runtime.task import Pending, Work
from .memory import Completion, NativeQueue, Retained, Waiting


@fieldwise_init
struct _Point(Movable):
    var queue: NativeQueue
    var event: DeviceEvent
    var number: UInt64
    var stamp: Optional[HostBuffer[DType.uint64]]


@fieldwise_init
struct _Duration(Work):
    comptime Result = UInt64
    var start: Completion
    var end: Completion
    var first: HostBuffer[DType.uint64]
    var last: HostBuffer[DType.uint64]

    def run(deinit self) raises -> UInt64:
        self.start.wait()
        self.end.wait()
        if self.last[0] < self.first[0]:
            raise Error("The second GPU mark precedes the first")
        return self.last[0] - self.first[0]


@fieldwise_init
struct Mark(ImplicitlyCopyable, Identifiable):
    var point: ArcPointer[_Point]

    def __is__(self, other: Self) -> Bool:
        return self.point is other.point

    def _through(self) -> Completion:
        return Completion(self.point[].queue, self.point[].event, self.point[].number)

    def reached(self, mut loop: Loop) -> Pending[NoneType]:
        return loop.work(Waiting(self._through()))

    def until(self, mut loop: Loop, next: Self) -> Pending[UInt64]:
        var first = self.point[].stamp
        var last = next.point[].stamp
        if not first or not last or self.point[].queue.ctx().device().id != next.point[].queue.ctx().device().id:
            var result = Pending[UInt64](loop)
            result.sender(loop).fail("GPU timing requires two marks on one supported device")
            return result^
        return loop.work(_Duration(self._through(), next._through(), first.unsafe_value(), last.unsafe_value()))


def _timestamp(queue: NativeQueue) raises -> Optional[HostBuffer[DType.uint64]]:
    if not queue.has("timing"):
        return None
    var ctx = queue.ctx()
    var clock = ctx.enqueue_create_buffer[.uint64](1)
    var result = ctx.enqueue_create_host_buffer[.uint64](1)
    var address = clock.unsafe_ptr()
    def stamp() {var}:
        comptime if is_nvidia_gpu():
            address[] = llvm_intrinsic["llvm.nvvm.read.ptx.sreg.globaltimer", UInt64, has_side_effect=True]()
    ctx.enqueue_closure(stamp, grid_dim=1, block_dim=1)
    ctx.enqueue_copy(result, clock)
    return result


def mark(queue: NativeQueue) raises -> Mark:
    if queue.state[].recording:
        raise Error("A GPU recording cannot contain a mark")
    var stamp = _timestamp(queue)
    var event = queue.state[].checkpoint()
    return Mark(ArcPointer(_Point(queue, event, queue.state[].number, stamp)))


def after(queue: NativeQueue, point: Mark) raises:
    if queue.state[].recording:
        raise Error("A GPU recording cannot wait for a mark")
    queue.ctx().stream().enqueue_wait_for(point.point[].event)


trait Recorder(Callback):
    def invoke(self, mut loop: Loop) raises Failure:
        ...


@fieldwise_init
struct _Graph(Movable):
    var graph: DeviceGraph
    var home: NativeQueue
    var retained: Retained

    def __deinit__(deinit self):
        self._order_release()

    def _order_release(self):
        for owner in self.retained.owners:
            try:
                if owner != self.home.ctx():
                    owner.enqueue_wait_for(self.home.ctx())
            except:
                try:
                    self.home.ctx().synchronize()
                except:
                    pass


@fieldwise_init
struct Steps(ImplicitlyCopyable, Identifiable):
    var value: ArcPointer[_Graph]

    def __is__(self, other: Self) -> Bool:
        return self.value is other.value


def record[F: Recorder, //](mut loop: Loop, queue: NativeQueue, commands: F) raises Failure -> Steps:
    if queue.state[].recording:
        raise Failure("Nested GPU recording", "gpu:core")
    var failure: Optional[Failure] = None
    def build[o: ImmOrigin](mut builder: DeviceGraphBuilder[o]) raises {mut loop, mut failure, imm queue, imm commands}:
        queue.state[].recording = builder.recording_context()
        try:
            commands.invoke(loop)
        except problem:
            failure = problem^
            raise Error("GPU recording failed")
        finally:
            queue.state[].recording = None
    try:
        if not queue.has("recording"):
            raise Error("GPU recording is unavailable")
        var graph = DeviceGraph.create(queue.ctx(), build)
        var retained = Retained()
        swap(queue.state[].retained, retained)
        return Steps(ArcPointer(_Graph(graph^, queue, retained^)))
    except problem:
        queue.state[].retained = Retained()
        if failure:
            raise failure.unsafe_value().copy()
        raise Failure(String(problem), "gpu:core")


def replay(queue: NativeQueue, steps: Steps) raises:
    var source = steps.value[].home
    if source.ctx().device().id != queue.ctx().device().id:
        raise Error("Cannot replay on a different GPU")
    if source.state[].recording or queue.state[].recording:
        raise Error("Cannot replay during GPU recording")
    if source is queue:
        queue.state[].dirty = True
        steps.value[].graph.replay()
        return
    # A MAX graph runs on the context that built it. Move its error slot
    # along with the ordering dependency, leaving older work on each queue.
    _ = source.state[].checkpoint()
    _ = queue.state[].checkpoint()
    source.ctx().enqueue_wait_for(queue.ctx())
    steps.value[].graph.replay()
    queue.ctx().enqueue_wait_for(source.ctx())
    queue.ctx().enqueue_copy_no_cross_stream_sync(queue.state[].slot, source.state[].slot)
    source.ctx().enqueue_wait_for(queue.ctx())
    source.ctx().enqueue_memset(source.state[].slot, 0)
    queue.state[].dirty = True
    for id in source.state[].places:
        queue.state[].places[id] = source.state[].places[id]
