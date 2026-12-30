var test = require('tape');
var retry = require('../../lib/retry');

function mainError(errors) {
  var operation = retry.operation();
  errors.forEach(function(error) {
    operation.errors().push(error);
  });
  return operation.mainError();
}

['constructor', 'toString', 'hasOwnProperty', '__proto__'].forEach(function(message) {
  test('mainError counts the message ' + message, function(t) {
    var first = new Error(message);
    var last = new Error(message);
    var other = new Error('other error');

    t.strictEqual(mainError([first]), first, 'returns the only error');
    t.strictEqual(mainError([first, other, last]), last,
      'returns the last instance of the most frequent message');
    t.strictEqual(mainError([other, first]), first,
      'selects the last error when message counts tie');
    t.strictEqual(mainError([first, other]), other,
      'preserves tie-breaking in the reverse order');
    t.end();
  });

  test('wrap preserves a failure with the message ' + message, function(t) {
    t.plan(1);
    var error = new Error(message);
    var object = {
      method: function(callback) { callback(error); }
    };

    retry.wrap(object, {retries: 0});
    object.method(function(err) {
      t.strictEqual(err, error, 'does not turn a failure into a null error');
    });
  });
});

test('mainError returns null before any error occurs', function(t) {
  t.strictEqual(mainError([]), null);
  t.end();
});
