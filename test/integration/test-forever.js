var common = require('../common');
var assert = common.assert;
var retry = require(common.dir.lib + '/retry');

(function testForeverUsesFirstTimeout() {
  var operation = retry.operation({
    retries: 0,
    minTimeout: 100,
    maxTimeout: 100,
    forever: true
  });

  operation.attempt(function(numAttempt) {
    console.log('>numAttempt', numAttempt);
    var err = new Error("foo");
    if (numAttempt == 10) {
      operation.stop();
    }

    if (operation.retry(err)) {
      return;
    }
  });
})();

(function testInfiniteRetriesRetryForever() {
  var operation = retry.operation({
    retries: Infinity,
    minTimeout: 1,
    factor: 1
  });

  operation.attempt(function(numAttempt) {
    if (operation.retry(new Error('foo'))) {
      if (numAttempt === 20) {
        operation.stop();
        assert.equal(operation.errors().length, 1);
      }
      return;
    }

    assert.fail('stopped retrying after ' + numAttempt + ' attempts');
  });
})();

(function testInfiniteRetriesRepeatTheLastTimeout() {
  [undefined, true].forEach(function(consistentOperationTimeouts) {
    var originalSetTimeout = global.setTimeout;
    var originalClearTimeout = global.clearTimeout;
    var delays = [];
    var timers = [];
    global.setTimeout = function(callback, delay) {
      delays.push(Number(delay));
      timers.push(callback);
      return {};
    };
    global.clearTimeout = function() {};

    try {
      var operation = retry.operation({
        retries: Infinity,
        minTimeout: 1000,
        maxTimeout: 4000,
        consistentOperationTimeouts: consistentOperationTimeouts
      });
      operation.attempt(function() {});
      for (var i = 0; i < 6; i++) {
        assert.strictEqual(operation.retry(new Error('foo')), true);
        timers[i]();
      }
      operation.stop();
    } finally {
      global.setTimeout = originalSetTimeout;
      global.clearTimeout = originalClearTimeout;
    }

    assert.deepStrictEqual(delays, [1000, 2000, 4000, 4000, 4000, 4000]);
    assert.strictEqual(operation.errors().length, 1);
  });
})();
