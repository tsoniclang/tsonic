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

pub async fn nested(count: i32) -> i32 {
    let mut sum = 0;
    for i in 0..count { sum = sum % 1000 + fifth(i).await; }
    sum
}
