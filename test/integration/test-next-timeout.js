var common = require('../common');
var assert = common.assert;
var retry = require(common.dir.lib + '/retry');

(function testNextTimeout() {
  var operation = retry.operation([1, 2]);
  var nextTimeouts = [];
  assert.strictEqual(operation.nextTimeout(), null);

  operation.attempt(function() {
    operation.retry(new Error('foo'));
    nextTimeouts.push(operation.nextTimeout());
  });

  process.on('exit', function() {
    assert.deepStrictEqual(nextTimeouts, [1, 2, null]);
  });
})();

(function testNextTimeoutWhenRetryingForever() {
  var operation = retry.operation({retries: 1, minTimeout: 1, forever: true});
  var nextTimeouts = [];

  operation.attempt(function(attempt) {
    operation.retry(new Error('foo'));
    nextTimeouts.push(operation.nextTimeout());
    if (attempt === 3) {
      operation.stop();
      nextTimeouts.push(operation.nextTimeout());
    }
  });

  process.on('exit', function() {
    assert.deepStrictEqual(nextTimeouts, [1, 1, 1, null]);
  });
})();

function withFakeTimers(fn) {
  var originalSetTimeout = global.setTimeout;
  var originalClearTimeout = global.clearTimeout;
  var timers = [];
  global.setTimeout = function(callback, delay) {
    var timer = {callback: callback, delay: delay};
    timers.push(timer);
    return timer;
  };
  global.clearTimeout = function() {};

  try {
    fn(timers);
  } finally {
    global.setTimeout = originalSetTimeout;
    global.clearTimeout = originalClearTimeout;
  }
}

(function testNextTimeoutMatchesScheduledDelayInBothForeverModes() {
  [undefined, true].forEach(function(consistentOperationTimeouts) {
    withFakeTimers(function(timers) {
      var operation = retry.operation({
        retries: 2,
        minTimeout: 10,
        randomize: true,
        forever: true,
        consistentOperationTimeouts: consistentOperationTimeouts
      });
      var nextTimeouts = [];
      operation.attempt(function() {});
      for (var i = 0; i < 4; i++) {
        assert.strictEqual(operation.retry(new Error('foo')), true);
        nextTimeouts.push(operation.nextTimeout());
        timers[i].callback();
      }
      operation.stop();

      nextTimeouts.forEach(function(nextTimeout, i) {
        assert.strictEqual(typeof nextTimeout, 'number');
        assert.strictEqual(nextTimeout, Number(timers[i].delay));
      });
      assert.strictEqual(nextTimeouts[2], nextTimeouts[1]);
      assert.strictEqual(nextTimeouts[3], nextTimeouts[1]);
    });
  });
})();

(function testNextTimeoutIsNullWhenNothingIsScheduled() {
  withFakeTimers(function() {
    var operation = retry.operation([5, 6]);
    operation.attempt(function() {});

    assert.strictEqual(operation.retry(new Error('foo')), true);
    assert.strictEqual(operation.nextTimeout(), 5);
    assert.strictEqual(operation.retry(null), false);
    assert.strictEqual(operation.nextTimeout(), null);

    assert.strictEqual(operation.retry(new Error('foo')), true);
    assert.strictEqual(operation.nextTimeout(), 6);
    operation.reset();
    assert.strictEqual(operation.nextTimeout(), null);

    assert.strictEqual(operation.retry(new Error('foo')), true);
    assert.strictEqual(operation.nextTimeout(), 5);
    operation.stop();
    assert.strictEqual(operation.nextTimeout(), null);
    assert.strictEqual(operation.retry(new Error('foo')), false);
    assert.strictEqual(operation.nextTimeout(), null);
  });
})();

(function testNextTimeoutIsNullOnceMaxRetryTimeIsReached() {
  withFakeTimers(function() {
    var operation = retry.operation({retries: 3, minTimeout: 5, maxRetryTime: 1000});
    operation.attempt(function() {});

    assert.strictEqual(operation.retry(new Error('foo')), true);
    assert.strictEqual(operation.nextTimeout(), 5);
    operation._operationStart -= 1000;
    assert.strictEqual(operation.retry(new Error('foo')), false);
    assert.strictEqual(operation.nextTimeout(), null);
  });
})();
