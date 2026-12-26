// The root future stays on this thread. Only the wake token crosses threads.
use crate::{Failure, Text};
use std::future::Future;
use std::pin::pin;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::task::{Context, Poll, Wake, Waker};
use std::thread::{self, Thread};

struct Ready {
    thread: Thread,
    tokens: std::sync::atomic::AtomicUsize,
    signal: AtomicBool,
}

struct Token(Arc<Ready>);

impl Drop for Token {
    fn drop(&mut self) {
        if self.0.tokens.fetch_sub(1, Ordering::Release) == 1 {
            self.0.thread.unpark();
        }
    }
}

impl Wake for Token {
    fn wake(self: Arc<Self>) {
        self.wake_by_ref();
    }

    fn wake_by_ref(self: &Arc<Self>) {
        if !self.0.signal.swap(true, Ordering::Release) {
            self.0.thread.unpark();
        }
    }
}

pub fn drive<T>(entry: impl Future<Output = Result<T, Failure>>) -> Result<T, Failure> {
    let mut entry = pin!(entry);
    let ready = Arc::new(Ready {
        thread: thread::current(),
        tokens: std::sync::atomic::AtomicUsize::new(0),
        signal: AtomicBool::new(false),
    });
    loop {
        ready.tokens.fetch_add(1, Ordering::Relaxed);
        let waker = Waker::from(Arc::new(Token(ready.clone())));
        let poll = entry.as_mut().poll(&mut Context::from_waker(&waker));
        drop(waker);
        match poll {
            Poll::Ready(result) => return result,
            Poll::Pending => {
                while !ready.signal.swap(false, Ordering::Acquire) {
                    if ready.tokens.load(Ordering::Acquire) == 0 {
                        if ready.signal.swap(false, Ordering::Acquire) {
                            break;
                        }
                        return Err(Failure::new(
                            Text::literal("No task can wake this thread"),
                            "main",
                        ));
                    }
                    thread::park();
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::future::poll_fn;

    #[test]
    fn wake_during_poll() {
        let mut first = true;
        let answer = drive(poll_fn(|cx| {
            if std::mem::take(&mut first) {
                cx.waker().wake_by_ref();
                Poll::Pending
            } else {
                Poll::Ready(Ok(42))
            }
        }));
        assert_eq!(answer.unwrap(), 42);
    }

    #[test]
    fn no_source() {
        assert!(drive(std::future::pending::<Result<(), Failure>>()).is_err());
    }
}
