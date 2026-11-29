import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test, mock } from 'node:test';
import { LoggingMiddleware } from '../dist/common/middleware/logging.middleware.js';

test('logging uses an operational allowlist and logs completion only once', () => {
  const logger = { log: mock.fn() };
  const middleware = new LoggingMiddleware(logger);
  const req = {
    method: 'GET',
    url: '/api/v1/health?token=private-query&name=private-name',
    requestId: 'test-request',
    socket: { remoteAddress: '127.0.0.1' },
    headers: {
      authorization: 'Bearer secret',
      cookie: 'session=secret',
      'X-CSRF-Token': 'secret',
      'user-agent': 'test-client',
      accept: ['application/json', 'text/plain'],
    },
  };
  const res = Object.assign(new EventEmitter(), { statusCode: 200 });
  const next = mock.fn();
  middleware.use(req, res, next);
  assert.equal(next.mock.callCount(), 1);
  res.emit('finish');
  res.emit('close');
  assert.equal(logger.log.mock.callCount(), 1);
  const [message, context] = logger.log.mock.calls[0].arguments;
  assert.equal(message, 'GET /api/v1/health 200');
  assert.equal(context.requestId, 'test-request');
  assert.equal(context.url, '/api/v1/health');
  assert.ok(context.durationMs >= 0);
  assert.deepEqual(Object.keys(context).sort(), ['durationMs', 'method', 'requestId', 'statusCode', 'url']);
  assert.doesNotMatch(JSON.stringify([message, context]), /secret|private-query|private-name|test-client/);
});
