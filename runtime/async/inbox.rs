// A waker carries only a number and the mailbox of the originating loop.
// No pointer to a thread-local frame crosses a thread boundary.
use std::collections::{HashSet, VecDeque};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::task::{Wake, Waker};
use std::thread::{self, Thread};
use std::time::Instant;

pub(crate) enum Ready {
    Task(usize),
    Timer,
}

pub(crate) struct Inbox {
    owner: Thread,
    ready: Mutex<Queue>,
    live: AtomicUsize,
}

#[derive(Default)]
struct Queue {
    order: VecDeque<usize>,
    ids: HashSet<usize>,
}

impl Queue {
    fn pop_front(&mut self) -> Option<usize> {
        let id = self.order.pop_front()?;
        self.ids.remove(&id);
        Some(id)
    }
}

struct Token {
    inbox: Arc<Inbox>,
    id: usize,
}

impl Inbox {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            owner: thread::current(),
            live: AtomicUsize::new(0),
            ready: Mutex::new(Queue::default()),
        })
    }

    pub fn waker(self: &Arc<Self>, id: usize) -> Waker {
        self.live.fetch_add(1, Ordering::Relaxed);
        Waker::from(Arc::new(Token {
            inbox: self.clone(),
            id,
        }))
    }

    pub fn send(&self, id: usize) {
        let mut queue = self.ready.lock().unwrap();
        if !queue.ids.insert(id) {
            return;
        }
        queue.order.push_back(id);
        drop(queue);
        self.owner.unpark();
    }

    pub fn next(&self, deadline: Option<Instant>, prefer_timer: bool) -> Option<Ready> {
        loop {
            if prefer_timer && deadline.is_some_and(|at| at <= Instant::now()) {
                return Some(Ready::Timer);
            }
            if let Some(id) = self.ready.lock().unwrap().pop_front() {
                return Some(Ready::Task(id));
            }
            if let Some(at) = deadline {
                let delay = at.saturating_duration_since(Instant::now());
                if delay.is_zero() { return Some(Ready::Timer); }
                thread::park_timeout(delay);
            } else if self.live.load(Ordering::Acquire) == 0 {
                // A sender enqueues before dropping the last token.
                return self.ready.lock().unwrap().pop_front().map(Ready::Task);
            } else {
                thread::park();
            }
        }
    }
}

impl Drop for Token {
    fn drop(&mut self) {
        if self.inbox.live.fetch_sub(1, Ordering::Release) == 1 {
            self.inbox.owner.unpark();
        }
    }
}

impl Wake for Token {
    fn wake(self: Arc<Self>) {
        self.wake_by_ref();
    }

    fn wake_by_ref(self: &Arc<Self>) {
        self.inbox.send(self.id);
    }
}
