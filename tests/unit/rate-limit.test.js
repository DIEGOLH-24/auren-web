import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createRateLimiter } from "../../server/rate-limit.js";

/* Reloj falso: avanzamos el tiempo a mano en vez de esperar. */
function fakeClock(start = 1_000_000) {
  let t = start;
  return { now: () => t, advance: (ms) => (t += ms) };
}

describe("createRateLimiter", () => {
  test("allows up to the limit and then blocks", () => {
    const clock = fakeClock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 60_000, now: clock.now });
    assert.equal(limiter.check("1.1.1.1").allowed, true);
    assert.equal(limiter.check("1.1.1.1").allowed, true);
    assert.equal(limiter.check("1.1.1.1").allowed, true);
    const blocked = limiter.check("1.1.1.1");
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.retryAfterSeconds, 60);
  });

  test("counts each IP separately", () => {
    const limiter = createRateLimiter({ limit: 1, now: fakeClock().now });
    assert.equal(limiter.check("a").allowed, true);
    assert.equal(limiter.check("b").allowed, true);
    assert.equal(limiter.check("a").allowed, false);
  });

  test("the window slides: old requests stop counting", () => {
    const clock = fakeClock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 60_000, now: clock.now });
    limiter.check("ip");
    clock.advance(30_000);
    limiter.check("ip");
    assert.equal(limiter.check("ip").allowed, false);

    clock.advance(30_001); // the first request is now older than 60 s
    assert.equal(limiter.check("ip").allowed, true);
    assert.equal(limiter.check("ip").allowed, false);
  });

  test("Retry-After tells when the oldest request expires", () => {
    const clock = fakeClock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000, now: clock.now });
    limiter.check("ip");
    clock.advance(45_000);
    assert.equal(limiter.check("ip").retryAfterSeconds, 15);
  });

  test("blocked requests don't extend the block", () => {
    const clock = fakeClock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 10_000, now: clock.now });
    limiter.check("ip");
    for (let i = 0; i < 5; i++) {
      clock.advance(1_000);
      limiter.check("ip");
    }
    clock.advance(5_001);
    assert.equal(limiter.check("ip").allowed, true);
  });

  test("forgets stale IPs once many are tracked", () => {
    const clock = fakeClock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1_000, now: clock.now });
    for (let i = 0; i <= 5_001; i++) limiter.check(`ip-${i}`);
    clock.advance(2_000);
    limiter.check("new");
    assert.equal(limiter.size(), 1);
  });
});
