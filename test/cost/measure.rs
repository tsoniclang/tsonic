use std::fmt::Debug;
use std::hint::black_box;
use std::time::Instant;

fn time<T>(repeat: usize, run: &mut impl FnMut() -> T) -> u128 {
    let before = Instant::now();
    for _ in 0..repeat { black_box(run()); }
    before.elapsed().as_nanos()
}

#[cfg(feature = "allocations")]
pub fn pair<T: PartialEq + Debug>(name: &str, _: usize, mut hand: impl FnMut() -> T, mut generated: impl FnMut() -> T) {
    use crate::heap::ALLOCATIONS;
    use std::sync::atomic::Ordering::Relaxed;
    assert_eq!(hand(), generated(), "{name} produced different answers");
    let start = ALLOCATIONS.load(Relaxed);
    drop(black_box(hand()));
    let middle = ALLOCATIONS.load(Relaxed);
    drop(black_box(generated()));
    let end = ALLOCATIONS.load(Relaxed);
    println!("{name} {} {}", middle - start, end - middle);
}

#[cfg(not(feature = "allocations"))]
pub fn pair<T: PartialEq + Debug>(name: &str, repeat: usize, mut hand: impl FnMut() -> T, mut generated: impl FnMut() -> T) {
    assert_eq!(hand(), generated(), "{name} produced different answers");
    let mut native = u128::MAX;
    let mut emitted = u128::MAX;
    for turn in 0..15 {
        if turn % 2 == 0 {
            native = native.min(time(repeat, &mut hand));
            emitted = emitted.min(time(repeat, &mut generated));
        } else {
            emitted = emitted.min(time(repeat, &mut generated));
            native = native.min(time(repeat, &mut hand));
        }
    }
    println!("{name} {native} {emitted}");
}

// This pair only contains tasks that are already ready at every await.
pub fn delivered<T: 'static>(task: tsonic_runtime::task::Task<T>) -> T {
    use tsonic_runtime::task::Delivery::*;
    match ready(task.wait()) {
        Delivered(value) => value,
        Failed(error) => panic!("ready task failed: {error:?}"),
        Closed(_) => panic!("ready task closed before delivery"),
    }
}

pub fn ready<F: Future>(future: F) -> F::Output {
    use std::task::{Context, Poll, Waker};
    let mut future = std::pin::pin!(future);
    match future.as_mut().poll(&mut Context::from_waker(Waker::noop())) {
        Poll::Ready(answer) => answer,
        Poll::Pending => panic!("unexpected suspension in the ready-task pair"),
    }
}
