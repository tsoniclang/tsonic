// A waker carries only a number and the mailbox of the originating loop.
// No pointer to a thread-local frame crosses a thread boundary.
use crate::poller::{Kernel, Poller};
use std::sync::OnceLock;
use std::collections::{HashSet, VecDeque};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::task::{Wake, Waker};
use std::thread::{self, Thread};
use std::time::Instant;

pub(crate) enum Ready {
    Task(usize),
    Timer,
    Watch(usize),
}

pub(crate) struct Inbox {
    owner: Thread,
    kernel: OnceLock<Kernel>,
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
            kernel: OnceLock::new(),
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
        self.notify();
    }

    pub fn kernel(&self) -> std::io::Result<&Kernel> {
        // Only the loop owner initializes this. Foreign threads can notify.
        if self.kernel.get().is_none() {
            let _ = self.kernel.set(Kernel::new()?);
        }
        Ok(self.kernel.get().unwrap())
    }

    fn notify(&self) {
        if let Some(kernel) = self.kernel.get() { kernel.notify(); }
        self.owner.unpark();
    }

    pub fn next(&self, deadline: Option<Instant>, previous: Ready, poller: &Poller)
        -> std::io::Result<Option<Ready>>
    {
        let first = match previous { Ready::Task(_) => 1, Ready::Timer => 2, Ready::Watch(_) => 0 };
        let kernel = self.kernel.get().filter(|_| poller.active());
        loop {
            for offset in 0..3 {
                match (first + offset) % 3 {
                    0 => if let Some(id) = self.ready.lock().unwrap().pop_front() {
                        return Ok(Some(Ready::Task(id)));
                    },
                    1 => if deadline.is_some_and(|at| at <= Instant::now()) {
                        return Ok(Some(Ready::Timer));
                    },
                    _ => if let Some(port) = kernel {
                        if let Some(id) = poller.next_pending() { return Ok(Some(Ready::Watch(id))); }
                        if let Some(id) = port.wait(poller, Some(std::time::Duration::ZERO))? {
                            return Ok(Some(Ready::Watch(id)));
                        }
                    },
                }
            }
            let delay = deadline.map(|at| at.saturating_duration_since(Instant::now()));
            if let Some(port) = kernel {
                // The nonblocking probe may have drained a concurrent wake.
                if !self.ready.lock().unwrap().order.is_empty() { continue; }
                if let Some(id) = poller.block(|| port.wait(poller, delay))? { return Ok(Some(Ready::Watch(id))); }
            } else if let Some(duration) = delay {
                poller.block(|| thread::park_timeout(duration));
            } else if self.live.load(Ordering::Acquire) == 0 {
                return Ok(self.ready.lock().unwrap().pop_front().map(Ready::Task));
            } else {
                poller.block(thread::park);
            }
        }
    }
}

impl Drop for Token {
    fn drop(&mut self) {
        if self.inbox.live.fetch_sub(1, Ordering::Release) == 1 {
            self.inbox.notify();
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
