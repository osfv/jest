/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {extractSummary} from '../Utils';
import runJest from '../runJest';

test('console printing', () => {
  const {stderr, exitCode} = runJest('console-after-teardown', [
    'console.test.js',
  ]);
  const {rest} = extractSummary(stderr);

  expect(exitCode).toBe(1);

  const withoutTrace = rest.split('\n').slice(0, -3).join('\n');

  expect(withoutTrace).toMatchSnapshot();
});

test('rejects a log from setImmediate after the last test', () => {
  const {stderr, exitCode} = runJest('console-after-teardown', [
    'immediate.test.js',
    '--runInBand',
    '--waitForUnhandledRejections=false',
  ]);

  expect(exitCode).toBe(1);
  expect(stderr).toContain('Cannot log after tests are done.');
  expect(stderr).toContain('Attempted to log "late".');
  expect(stderr).toContain('cleanup');
  expect(stderr).not.toContain('Attempted to log "cleanup".');
});
