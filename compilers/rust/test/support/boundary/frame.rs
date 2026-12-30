use std::cell::{Cell, RefCell};
use std::collections::BTreeMap;
use std::future::poll_fn;
use std::pin::{Pin, pin};
use std::rc::Rc;
use std::sync::{Mutex, atomic::{AtomicI32, Ordering}};
use std::task::{Context, Poll, Waker};
use tsonic_runtime::Failure;

#[derive(Clone, Default)]
pub struct Executor;

impl Executor {
    pub fn enter(&self, job: impl FnOnce(&Self) -> Result<(), Failure>) -> Result<(), Failure> {
        job(self)
    }

    pub fn close(&mut self) -> Result<(), Failure> {
        finish(async { Ok(()) })
    }
}

struct Frame {
    poll: Box<dyn Fn() -> Result<i32, Failure>>,
    end: Box<dyn Fn() -> Result<(), Failure>>,
}

thread_local! {
    static TURN: Cell<u64> = const { Cell::new(0) };
    static FRAMES: RefCell<BTreeMap<i32, Rc<Frame>>> = const { RefCell::new(BTreeMap::new()) };
}

// Polling a child again in the same driver turn does not deliver a new event.
pub struct Turn(u64);
pub fn later() -> Turn { Turn(TURN.get()) }

impl Future for Turn {
    type Output = Result<(), Failure>;
    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output> {
        if self.0 != TURN.get() {
            return Poll::Ready(Ok(()));
        }
        cx.waker().wake_by_ref();
        Poll::Pending
    }
}

pub fn close_later(_: Pin<&mut Turn>) -> Result<(), Failure> { Ok(()) }

// Only the ticket and the client's waker can cross threads. A live ticket
// without a waker is ready. Never hold either registry across a callback.
static SIGNALS: Mutex<BTreeMap<i32, Option<Waker>>> = Mutex::new(BTreeMap::new());
static NEXT: AtomicI32 = AtomicI32::new(1);

pub fn register(
    poll: impl Fn() -> Result<i32, Failure> + 'static,
    end: impl Fn() -> Result<(), Failure> + 'static,
    _independent: bool,
    _: &Executor,
) -> Result<i32, Failure> {
    let ticket = NEXT.fetch_add(1, Ordering::Relaxed);
    assert!(ticket > 0);
    let frame = Rc::new(Frame { poll: Box::new(poll), end: Box::new(end) });
    FRAMES.with_borrow_mut(|items| items.insert(ticket, frame));
    SIGNALS.lock().unwrap().insert(ticket, None);
    Ok(ticket)
}

pub fn wake(ticket: i32) {
    let owner = SIGNALS.lock().unwrap().get_mut(&ticket).and_then(Option::take);
    if let Some(waker) = owner {
        waker.wake();
    }
}

pub fn stop(ticket: i32, _: &Executor) -> Result<(), Failure> { retire_ticket(ticket) }

// Removing the last ticket leaves an allocated B-tree root. Its storage
// belongs to the call that registered the ticket.
fn unregister<T>(registry: &mut BTreeMap<i32, T>, ticket: i32) -> Option<T> {
    let item = registry.remove(&ticket);
    if registry.is_empty() {
        *registry = BTreeMap::new();
    }
    item
}

fn retire_ticket(ticket: i32) -> Result<(), Failure> {
    let frame = FRAMES.with_borrow_mut(|items| unregister(items, ticket));
    if let Some(frame) = frame {
        let owner = unregister(&mut SIGNALS.lock().unwrap(), ticket);
        drop(owner);
        (frame.end)()?;
    }
    Ok(())
}

fn resume(owner: &Waker) -> Result<(), Failure> {
    let tickets = FRAMES.with_borrow(|items| items.keys().copied().collect::<Vec<_>>());
    for ticket in tickets {
        let ready = {
            let mut signals = SIGNALS.lock().unwrap();
            let Some(signal) = signals.get_mut(&ticket) else { continue };
            signal.replace(owner.clone()).is_none()
        };
        if !ready {
            continue;
        }
        let frame = FRAMES.with_borrow(|items| items[&ticket].clone());
        match (frame.poll)() {
            Ok(1) => retire_ticket(ticket)?,
            Ok(0) => {} // local wait
            Ok(-1) => {} // a foreign wake can arrive before this poll returns
            Ok(other) => panic!("invalid poll status {other}"),
            Err(error) => {
                retire_ticket(ticket)?;
                return Err(error);
            }
        }
    }
    Ok(())
}

fn retire(mut error: Failure) -> Failure {
    while let Some(ticket) = FRAMES.with_borrow(|items| items.keys().next().copied()) {
        if let Err(last) = retire_ticket(ticket) {
            error = last;
        }
    }
    error
}

pub async fn drive<T>(entry: impl Future<Output = Result<T, Failure>>) -> Result<T, Failure> {
    let mut entry = pin!(entry);
    let mut result = None;
    poll_fn(|cx| {
        TURN.set(TURN.get().wrapping_add(1));
        if result.is_none() {
            match entry.as_mut().poll(cx) {
                Poll::Ready(Ok(value)) => result = Some(value),
                Poll::Ready(Err(error)) => return Poll::Ready(Err(retire(error))),
                Poll::Pending => {}
            }
        }
        if let Err(error) = resume(cx.waker()) {
            return Poll::Ready(Err(retire(error)));
        }
        FRAMES.with_borrow(|items| {
            if items.is_empty() {
                if let Some(value) = result.take() {
                    return Poll::Ready(Ok(value));
                }
            } else {
                let signals = SIGNALS.lock().unwrap();
                if items.keys().any(|id| signals[id].is_none()) {
                    cx.waker().wake_by_ref();
                }
            }
            Poll::Pending
        })
    }).await
}

// The client owns the thread. A wake racing park leaves a token for this
// thread, including a wake delivered while an entry is being polled.
pub fn finish<T>(entry: impl Future<Output = Result<T, Failure>>) -> Result<T, Failure> {
    use std::sync::Arc;
    use std::task::Wake;
    use std::thread;

    struct Owner(thread::Thread);
    impl Wake for Owner {
        fn wake(self: Arc<Self>) { self.0.unpark(); }
    }

    let owner = Waker::from(Arc::new(Owner(thread::current())));
    let mut cx = Context::from_waker(&owner);
    let mut running = pin!(drive(entry));
    loop {
        match running.as_mut().poll(&mut cx) {
            Poll::Ready(value) => return value,
            Poll::Pending => thread::park(),
        }
    }
}
