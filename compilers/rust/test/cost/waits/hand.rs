pub fn items(count: i32) -> i64 {
    (0..count).filter(|i| i % 3 != 0).map(i64::from).sum()
}

pub fn early(count: i32) -> i64 {
    let mut sum = 0;
    for item in (0..count).filter(|i| i % 3 != 0) {
        if item > count >> 1 { break; }
        sum += i64::from(item);
    }
    sum
}

async fn first(value: i32) -> i32 { value % 7 }
async fn second(value: i32) -> i32 { first(value).await + 1 }
async fn third(value: i32) -> i32 { second(value).await + 1 }
async fn fourth(value: i32) -> i32 { third(value).await + 1 }
async fn fifth(value: i32) -> i32 { fourth(value).await + 1 }

// A public task starts on the installed loop before it is returned.
pub fn start_nested(count: i32) -> tsonic_runtime::task::Task<i32> {
    tsonic_runtime::start::require("nested").unwrap();
    tsonic_runtime::task::begin(nested(count), |_| Ok(()), "nested").unwrap()
}

pub async fn nested(count: i32) -> tsonic_runtime::task::Delivery<i32> {
    let mut sum = 0;
    for i in 0..count { sum = sum % 1000 + fifth(i).await; }
    tsonic_runtime::task::Delivery::Delivered(sum)
}

pub fn returned(count: i32) -> i64 {
    let mut sum = 0;
    for item in (0..count).filter(|i| i % 3 != 0) {
        if item > count >> 1 { return sum; }
        sum += i64::from(item);
    }
    -1
}

pub fn throwing(count: i32) -> i64 {
    let mut sum = 0;
    let stop = (count >> 1) + 1;
    for item in (0..count).filter(|i| i % 3 != 0) {
        let Some(value) = 100000i32.checked_div(item - stop) else { return sum; };
        sum += i64::from(value);
    }
    -1
}

pub fn continued(count: i32) -> i64 {
    let mut sum = 0;
    'outer: for _ in 0..2 {
        for item in (0..count).filter(|i| i % 3 != 0) {
            if item > count >> 1 { continue 'outer; }
            sum += i64::from(item);
        }
        return -1;
    }
    sum
}

fn numbers(count: i32) -> impl Iterator<Item = i32> {
    (0..count).filter(|i| i % 3 != 0)
}

struct Stream(std::ops::Range<i32>);

impl Stream {
    async fn next<const WAIT: bool>(&mut self) -> Option<i32> {
        for i in self.0.by_ref() {
            if WAIT && i & 1023 == 0 { generated::clock::tick().await.unwrap(); }
            if i % 3 != 0 { return Some(i); }
        }
        None
    }
}

pub async fn async_ready(count: i32) -> i64 {
    let mut items = Stream(0..count);
    let mut sum = 0;
    while let Some(item) = items.next::<false>().await { sum += i64::from(item); }
    sum
}

pub async fn async_waiting(count: i32) -> i64 {
    let mut items = Stream(0..count);
    let mut sum = 0;
    while let Some(item) = items.next::<true>().await { sum += i64::from(item); }
    sum
}

pub async fn body_waiting(count: i32) -> i64 {
    let mut sum = 0;
    for item in numbers(count) {
        if item & 1023 == 0 { generated::clock::tick().await.unwrap(); }
        sum += i64::from(item);
    }
    sum
}

fn through(count: i32) -> impl Iterator<Item = i32> { numbers(count) }

pub fn delegated(count: i32) -> i64 { through(count).map(i64::from).sum() }

fn branch(lo: i32, hi: i32, each: &mut impl FnMut(i32)) {
    if hi - lo <= 64 {
        for item in lo..hi { if item % 3 != 0 { each(item); } }
    } else {
        let mid = lo + ((hi - lo) >> 1);
        branch(lo, mid, each);
        branch(mid, hi, each);
    }
}

pub fn tree(count: i32) -> i64 {
    let mut sum = 0;
    branch(0, count, &mut |n| sum += i64::from(n));
    sum
}

fn consume(items: impl Iterator<Item = i32>) -> i64 { items.map(i64::from).sum() }

pub fn passed(count: i32) -> i64 { consume(numbers(count)) }

struct Holder<I> { items: I }

pub fn stored(count: i32) -> i64 {
    let holder = Holder { items: numbers(count) };
    let Holder { items } = holder;
    items.map(i64::from).sum()
}

pub fn repeated(count: i32) -> i64 {
    let mut sum = 0;
    for item in numbers(count) {
        if item > count >> 1 { break; }
        sum += i64::from(item);
    }
    for item in numbers(count) { sum += i64::from(item); }
    sum
}
