use std::{future::Future, sync::Arc, task::{Context, Poll, Wake, Waker}};
struct Notification(std::thread::Thread);
impl Wake for Notification {
    fn wake(self: Arc<Self>) { self.0.unpark(); }
}

pub fn sample(n: u32) -> u32 {
    let waker = Waker::from(Arc::new(Notification(std::thread::current())));
    let mut context = Context::from_waker(&waker);
    let mut sum = 0u32;
    for i in 1..=n {
        let mut pending = true;
        let mut turn = std::pin::pin!(std::future::poll_fn(|cx| {
            if std::mem::take(&mut pending) {
                cx.waker().wake_by_ref();
                Poll::Pending
            } else { Poll::Ready(i) }
        }));
        loop {
            if let Poll::Ready(value) = turn.as_mut().poll(&mut context) {
                sum += value;
                break;
            }
            std::thread::park();
        }
    }
    sum
}
