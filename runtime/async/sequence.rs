// The allocation stays pinned while the sequence handle moves. Only the
// producer holds Items, and only the consumer may poll or close the frame.
use crate::Failure;
use std::cell::Cell;
use std::future::{Future, poll_fn};
use std::pin::Pin;
use std::ptr::NonNull;
use std::task::{Context, Poll, Waker};

struct Channel<T> {
    item: Cell<Option<T>>,
    closing: Cell<bool>,
}

pub struct Items<T>(NonNull<Channel<T>>);

impl<T> Items<T> {
    fn channel(&self) -> &Channel<T> {
        // The constructor requires that the producer retain the only handle.
        unsafe { self.0.as_ref() }
    }

    pub fn check(&self) -> Result<(), Failure> {
        if self.channel().closing.get() {
            Err(Failure::close())
        } else {
            Ok(())
        }
    }

    pub async fn give(&self, value: T) -> Result<(), Failure> {
        let mut next = Some(value);
        poll_fn(|_| {
            if let Some(item) = next.take() {
                self.channel().item.set(Some(item));
                Poll::Pending
            } else {
                Poll::Ready(self.check())
            }
        })
        .await
    }
}

type Step<T> = unsafe fn(NonNull<Head<T>>, &mut Context<'_>) -> Poll<Result<Option<T>, Failure>>;

enum Driver<T> {
    Future(Step<T>),
    Cursor(unsafe fn(NonNull<Head<T>>) -> Result<Option<T>, Failure>),
}

#[repr(C)]
struct Head<T> {
    channel: Channel<T>,
    driver: Driver<T>,
    free: unsafe fn(NonNull<Head<T>>),
}

#[repr(C)]
struct Block<T, F> {
    head: Head<T>,
    frame: Option<F>,
}

unsafe fn step<T, F>(
    head: NonNull<Head<T>>,
    cx: &mut Context<'_>,
) -> Poll<Result<Option<T>, Failure>>
where
    F: Future<Output = Result<(), Failure>>,
{
    // repr(C) puts the header first. Borrow only the frame while polling:
    // the producer accesses the disjoint channel through its original pointer.
    let block = head.cast::<Block<T, F>>().as_ptr();
    // The block stays at its allocated address until free. After the first
    // poll the frame is only dropped in place, never taken or overwritten.
    let frame = unsafe { Pin::new_unchecked(&mut (*block).frame) };
    let future = frame
        .as_pin_mut()
        .expect("producer was installed before polling");
    match future.poll(cx) {
        Poll::Ready(result) => Poll::Ready(result.map(|()| None)),
        // The producer has returned. The initialized header remains live.
        Poll::Pending => match unsafe { &(*block).head.channel }.item.take() {
            Some(value) => Poll::Ready(Ok(Some(value))),
            None => Poll::Pending,
        },
    }
}

unsafe fn free<T, F>(head: NonNull<Head<T>>) {
    // The producer cannot be polled after the owner removes its handle.
    unsafe { drop(Box::from_raw(head.cast::<Block<T, F>>().as_ptr())) }
}

struct Owner<T>(Option<NonNull<Head<T>>>);

impl<T> Owner<T> {
    fn finish(&mut self) {
        if let Some(head) = self.0.take() {
            // Taking the sole handle consumes the matching allocation once.
            let free = unsafe { head.as_ref() }.free;
            unsafe { free(head) };
        }
    }

    fn poll(&mut self, cx: &mut Context<'_>) -> Poll<Result<Option<T>, Failure>> {
        let Some(head) = self.0 else {
            return Poll::Ready(Ok(None));
        };
        // A live handle pairs this allocation with its monomorphized poll.
        let Driver::Future(poll) = (unsafe { &head.as_ref().driver }) else { unreachable!() };
        let result = unsafe { poll(head, cx) };
        if matches!(result, Poll::Ready(Err(_) | Ok(None))) {
            self.finish();
        }
        result
    }

    fn close(&mut self) -> Result<(), Failure> {
        let Some(head) = self.0 else { return Ok(()) };
        // The unique owner keeps the header live until finish.
        let header = unsafe { head.as_ref() };
        if matches!(header.driver, Driver::Cursor(_)) {
            self.finish();
            return Ok(());
        }
        header.channel.closing.set(true);
        match crate::task::close_poll(|| self.poll(&mut Context::from_waker(Waker::noop()))) {
            Poll::Ready(Err(failure)) => crate::task::close_result(failure),
            Poll::Ready(Ok(None)) => Ok(()),
            _ => panic!("generator suspended during close"),
        }
    }
}

impl<T> Drop for Owner<T> {
    fn drop(&mut self) {
        self.finish();
    }
}

fn make<T, F>(build: impl FnOnce(Items<T>) -> F) -> Owner<T>
where
    F: Future<Output = Result<(), Failure>>,
{
    let channel = Channel {
        item: Cell::new(None),
        closing: Cell::new(false),
    };
    let head = Head {
        channel,
        driver: Driver::Future(step::<T, F>),
        free: free::<T, F>,
    };
    let raw = Box::into_raw(Box::new(Block::<T, F> { head, frame: None }));
    // Install the owner before calling build so a panic frees the empty block.
    let owner = Owner(Some(NonNull::new(raw).unwrap().cast()));
    // The channel is initialized in the live block and disjoint from frame.
    let channel = unsafe { &raw mut (*raw).head.channel };
    let items = Items(NonNull::new(channel).unwrap());
    let frame = build(items);
    // No poll can run yet. Only the channel was exposed to build.
    unsafe { (*raw).frame = Some(frame) };
    owner
}

pub struct Sequence<T>(Owner<T>);
pub struct AsyncSequence<T>(Owner<T>);

/// # Safety
/// The builder must retain Items exclusively within its returned frame.
/// Its borrows must outlive the sequence. Check for close before the body,
/// and suspend only at give. Every close must finish in one poll.
pub unsafe fn sequence<T, F>(build: impl FnOnce(Items<T>) -> F) -> Sequence<T>
where
    F: Future<Output = Result<(), Failure>>,
{
    Sequence(make(build))
}

/// # Safety
/// As for sequence. External waits must also observe close and finish
/// synchronously when the producer is polled with the closing flag set.
pub unsafe fn async_sequence<T, F>(build: impl FnOnce(Items<T>) -> F) -> AsyncSequence<T>
where
    F: Future<Output = Result<(), Failure>>,
{
    AsyncSequence(make(build))
}

// Only an escaping scalar cursor needs erasure. Its state contains no
// language owners, finalizers or loans. Dropping the closure closes it.
pub fn cursor<T, F>(advance: F) -> Sequence<T>
where
    F: FnMut() -> Result<Option<T>, Failure> + 'static,
{
    unsafe fn next<T, F: FnMut() -> Result<Option<T>, Failure>>(
        head: NonNull<Head<T>>,
    ) -> Result<Option<T>, Failure> {
        // repr(C) and the paired callback below establish the exact F.
        let frame = unsafe { &mut (*head.cast::<Block<T, F>>().as_ptr()).frame };
        frame.as_mut().unwrap()()
    }
    let head = Head {
        channel: Channel { item: Cell::new(None), closing: Cell::new(false) },
        driver: Driver::Cursor(next::<T, F>),
        free: free::<T, F>,
    };
    let raw = Box::into_raw(Box::new(Block { head, frame: Some(advance) }));
    Sequence(Owner(NonNull::new(raw).map(NonNull::cast)))
}

impl<T> Sequence<T> {
    pub fn next(&mut self) -> Result<Option<T>, Failure> {
        let Some(head) = self.0.0 else { return Ok(None) };
        // The cursor constructor pairs the live block with next for its F.
        if let Driver::Cursor(next) = unsafe { &head.as_ref().driver } {
            let result = unsafe { next(head) };
            if !matches!(result, Ok(Some(_))) { self.0.finish(); }
            return result;
        }
        let Poll::Ready(result) = self.0.poll(&mut Context::from_waker(Waker::noop())) else {
            panic!("synchronous generator waited without yielding");
        };
        result
    }

    pub fn close(mut self) -> Result<(), Failure> {
        self.0.close()
    }
}

impl<T> AsyncSequence<T> {
    pub async fn next(&mut self) -> Result<Option<T>, Failure> {
        poll_fn(|cx| {
            if !crate::task::closing() { return self.0.poll(cx); }
            // The suspended advance owns the producer. Its closed edge
            // consumes the sequence, even when cleanup returns normally.
            let mut error = self.0.close().err().unwrap_or_else(Failure::close);
            error.closing = true;
            Poll::Ready(Err(error))
        }).await
    }

    pub fn close(mut self) -> Result<(), Failure> {
        self.0.close()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn close_before_first_or_between_items() {
        for started in [false, true] {
            let seen = &Cell::new(0);
            let mut stream = unsafe {
                sequence(|items| async move {
                    let result = async {
                        items.check()?;
                        seen.set(1);
                        items.give(7).await?;
                        seen.set(2);
                        Ok(())
                    }
                    .await;
                    seen.set(seen.get() + 10);
                    result
                })
            };
            assert_eq!(seen.get(), 0);
            if started {
                assert_eq!(stream.next().unwrap(), Some(7));
            }
            stream.close().unwrap();
            assert_eq!(seen.get(), if started { 11 } else { 10 });
        }
    }

    #[test]
    fn async_stream_exhausts_once() {
        let mut stream = unsafe {
            async_sequence(|items| async move {
                items.check()?;
                items.give("word").await
            })
        };
        assert_eq!(crate::turns::drive(stream.next()).unwrap(), Some("word"));
        assert_eq!(crate::turns::drive(stream.next()).unwrap(), None);
        assert_eq!(crate::turns::drive(stream.next()).unwrap(), None);
        stream.close().unwrap();
    }
}

// Only selected for a release proven infallible by the compiler. Fallible
// release sites must use close directly and route the error through the plan.
impl<T> crate::Release for Sequence<T> {
    fn release(self) { self.close().expect("infallible sequence close"); }
}

impl<T> crate::Release for AsyncSequence<T> {
    fn release(self) { self.close().expect("infallible async sequence close"); }
}

impl<T> crate::TryRelease for Sequence<T> {
    fn try_release(self) -> Result<(), Failure> { self.close() }
}

impl<T> crate::TryRelease for AsyncSequence<T> {
    fn try_release(self) -> Result<(), Failure> { self.close() }
}

#[cfg(test)]
mod interrupted {
    use super::*;

    #[test]
    fn pending_advance_consumes_producer_even_if_cleanup_replaces_close() {
        for fails in [false, true] {
            let calls = &Cell::new(0);
            let mut stream = unsafe {
                async_sequence::<i32, _>(|items| async move {
                    items.check()?;
                    let result = poll_fn(|_| {
                        if crate::task::closing() { Poll::Ready(Err(Failure::close())) }
                        else { Poll::Pending }
                    }).await;
                    calls.set(calls.get() + 1);
                    if fails { return Err(Failure::new(crate::Text::literal("last"), "finally")); }
                    result
                })
            };
            let mut cx = Context::from_waker(Waker::noop());
            {
                let mut advance = std::pin::pin!(stream.next());
                assert!(advance.as_mut().poll(&mut cx).is_pending());
                let closed = crate::task::close_poll(|| advance.as_mut().poll(&mut cx));
                let Poll::Ready(Err(error)) = closed else { panic!("expected close") };
                assert!(error.closing);
                assert_eq!(error.place(), fails.then_some("finally"));
            }
            assert!(matches!(std::pin::pin!(stream.next()).poll(&mut cx), Poll::Ready(Ok(None))));
            stream.close().unwrap();
            assert_eq!(calls.get(), 1);
        }
    }
}

#[test]
fn direct_cursor_finishes_once_and_closes_without_advancing() {
    let mut n = 0;
    let mut items = cursor(move || {
        n += 1;
        assert!(n <= 2);
        Ok((n == 1).then_some(n))
    });
    assert_eq!(items.next().unwrap(), Some(1));
    assert_eq!(items.next().unwrap(), None);
    assert_eq!(items.next().unwrap(), None);
    items.close().unwrap();
    cursor::<i32, _>(|| panic!("advance on close")).close().unwrap();
}
