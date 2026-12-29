# The owner of a joined test invokes callbacks. Other threads can only mark a ticket.
from std.ffi import _Global
from native.loop import Executor
from std.os import abort
from tsonic_runtime.block import Address, Block, placeat
from tsonic_runtime.fault import Failure
from tsonic_runtime.frame import Keep
from tsonic_runtime.inbox import Condition, Lock


trait CasePoll(Movable):
    def invoke(self, loop: Executor) raises Failure -> Int32:
        ...

    def end(deinit self) raises Failure:
        ...


trait CaseEnd(Movable):
    def invoke(self, loop: Executor) raises Failure:
        ...

    def end(deinit self) raises Failure:
        ...


struct _Handlers[P: CasePoll, E: CaseEnd](Movable):
    var poll: Keep[Self.P]
    var finish: Keep[Self.E]

    def __init__(out self, var poll: Self.P, var finish: Self.E):
        self.poll = Keep[Self.P]()
        self.finish = Keep[Self.E]()
        self.poll.fill(poll^)
        self.finish.fill(finish^)


def _poll[P: CasePoll, E: CaseEnd](at: Address, executor: Executor) raises Failure -> Int32:
    return placeat[_Handlers[P, E]](at).poll.at().invoke(executor)


def _finish[P: CasePoll, E: CaseEnd](at: Address, executor: Executor) raises Failure:
    ref handlers = placeat[_Handlers[P, E]](at)
    var finish = handlers.finish.take()
    try:
        finish.invoke(executor)
    finally:
        try:
            finish^.end()
        finally:
            handlers.poll.take().end()


@fieldwise_init
struct _Turn(ImplicitlyCopyable):
    var ticket: Int32
    var at: Address
    var invoke: def(Address, Executor) raises Failure thin -> Int32


@fieldwise_init
struct _Entry(Movable):
    var turn: _Turn
    var callbacks: Block
    var finish: def(Address, Executor) raises Failure thin -> None
    var independent: Bool
    var mark: Int
    var foreign: Bool
    var polling: Bool
    var stopped: Bool


struct _Table(Movable):
    var lock: Lock
    var ready: Condition
    var issued: Int32
    var order: Int
    var entries: List[_Entry]

    def __init__(out self):
        self.lock = Lock()
        self.ready = Condition()
        self.issued = 0
        self.order = 0
        self.entries = List[_Entry]()

    def find(self, ticket: Int32) -> Int:
        for i in range(len(self.entries)):
            if self.entries[i].turn.ticket == ticket:
                return i
        return -1

    def mark(mut self, index: Int):
        if index >= 0 and not self.entries[index].stopped and not self.entries[index].mark:
            self.order += 1
            self.entries[index].mark = self.order
            self.ready.one()

    def remove(mut self, index: Int) -> _Entry:
        var entry = self.entries.pop(index)
        if not self.entries:
            self.entries = List[_Entry]()
        return entry^

    def next(mut self, waiting: Bool) -> Optional[_Turn]:
        while True:
            var live = waiting
            var foreign = False
            var first = -1
            for i in range(len(self.entries)):
                ref entry = self.entries[i]
                live = live or entry.independent
                foreign = foreign or entry.foreign
                if entry.mark and (first < 0 or self.entries[first].mark > entry.mark):
                    first = i
            if first >= 0:
                self.entries[first].mark = 0
                self.entries[first].polling = True
                return self.entries[first].turn
            if not live or not foreign:
                return None
            if self.ready.wait(self.lock) != 0:
                abort("case frame wait failed")


def _newtable() -> Optional[_Table]:
    return None


comptime _Owner = _Global["tsonic.test.frames", _newtable]


def prepareFrames():
    # Create the process mutex and condition before measuring each case's heap.
    try:
        ref owner = _Owner.get_or_create_ptr()[]
        if not owner:
            owner = _Table()
    except error:
        abort(String(error))


def finishFrames():
    # Every worker has stopped. The table must be empty before destroying the mutex.
    try:
        ref owner = _Owner.get_or_create_ptr()[]
        if owner:
            var table = owner.take()
            if table.entries:
                abort("case finished with live tickets")
    except error:
        abort(String(error))


def registerFrame[P: CasePoll, E: CaseEnd, //](
    var poll: P, var finish: E, independent: Bool, executor: Executor
) raises Failure -> Int32:
    var handlers = Block(_Handlers[P, E](poll^, finish^))
    try:
        ref table = _Owner.get_or_create_ptr()[].value()
        table.lock.enter()
        if table.issued == 2147483647:
            table.lock.leave()
            abort("case ticket space exhausted")
        table.issued += 1
        var ticket = table.issued
        var turn = _Turn(ticket, handlers.at, _poll[P, E])
        table.entries.append(_Entry(turn, handlers^, _finish[P, E], independent, 0, False, False, False))
        table.mark(len(table.entries) - 1)
        table.lock.leave()
        return ticket
    except error:
        abort(String(error))


def wakeFrame(ticket: Int32):
    try:
        ref table = _Owner.get_or_create_ptr()[].value()
        table.lock.enter()
        var index = table.find(ticket)
        table.mark(index)
        table.lock.leave()
    except error:
        abort(String(error))


def _retire(ticket: Int32, result: Optional[Int32], executor: Executor) raises Failure:
    var closed: Optional[_Entry] = None
    try:
        ref table = _Owner.get_or_create_ptr()[].value()
        table.lock.enter()
        var i = table.find(ticket)
        if i >= 0:
            if not result and table.entries[i].polling:
                table.entries[i].stopped = True
            elif not result or result.value() == 1 or table.entries[i].stopped:
                closed = table.remove(i)
            else:
                table.entries[i].polling = False
                table.entries[i].foreign = result.value() < 0
        table.lock.leave()
    except error:
        abort(String(error))
    if closed:
        var entry = closed.take()
        entry.finish(entry.callbacks.at, executor)
        _ = entry^


def stopFrame(ticket: Int32, executor: Executor) raises Failure:
    _retire(ticket, None, executor)


def stepCase(waiting: Bool, executor: Executor) raises Failure -> Bool:
    var turn: Optional[_Turn] = None
    try:
        ref table = _Owner.get_or_create_ptr()[].value()
        table.lock.enter()
        turn = table.next(waiting)
        table.lock.leave()
    except error:
        abort(String(error))
    if not turn:
        return False
    var job = turn.take()
    var result = Int32(1)
    try:
        result = job.invoke(job.at, executor)
    finally:
        _retire(job.ticket, result, executor)
    return True


def lastTicket() -> Optional[Int32]:
    var ticket: Optional[Int32] = None
    try:
        ref table = _Owner.get_or_create_ptr()[].value()
        table.lock.enter()
        if table.entries:
            ticket = table.entries[len(table.entries) - 1].turn.ticket
        table.lock.leave()
    except error:
        abort(String(error))
    return ticket
