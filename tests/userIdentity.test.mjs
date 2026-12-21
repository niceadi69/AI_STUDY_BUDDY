import test from 'node:test';
import assert from 'node:assert/strict';
import { displayUserName } from '../src/services/userIdentity.ts';

test('uses the signed-in display name, email username, or generic fallback', () => {
  assert.equal(displayUserName({ email: 'learner@example.com', user_metadata: { full_name: ' Sam Lee ' } }), 'Sam Lee');
  assert.equal(displayUserName({ email: 'learner@example.com', user_metadata: { display_name: ' ', name: 42 } }), 'learner');
  assert.equal(displayUserName(null), 'Student');
  assert.equal(displayUserName({ email: 'learner@example.com', user_metadata: { name: 'Sam' } }, ' Sam L '), 'Sam L');
});

