/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import exit from 'exit-x';
import {isPrintedError, runCLI} from '@jest/core';
import {run} from '../run';

jest.mock('exit-x');
jest.mock('../parseValidArgv', () => () => ({$0: 'jest', _: []}));
jest.mock('@jest/core', () => ({
  isPrintedError: jest.fn(() => false),
  runCLI: jest.fn(),
}));

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

async function reportError(error: Error) {
  jest.mocked(runCLI).mockRejectedValueOnce(error);
  const stderr = jest.spyOn(console, 'error').mockImplementation(() => {});

  await expect(run([])).rejects.toBe(error);
  expect(exit).toHaveBeenCalledWith(1);
  return stderr.mock.calls.flat().join('\n');
}

test('skips the whole cause chain when core already printed the error', async () => {
  const error = new Error('resolver failed', {cause: new Error('bad binding')});
  jest.mocked(isPrintedError).mockReturnValueOnce(true);

  const output = await reportError(error);

  expect(isPrintedError).toHaveBeenCalledWith(error);
  expect(output).toBe('');
});

test('prints each cause once even when the chain is circular', async () => {
  const cause = Object.assign(new Error('broken binding'), {
    code: 'ERR_DLOPEN_FAILED',
  });
  const error = new Error('resolver failed', {cause});
  cause.cause = error;

  const output = await reportError(error);

  expect(output.match(/resolver failed/g)).toHaveLength(1);
  expect(output.match(/broken binding/g)).toHaveLength(1);
  expect(output).toContain('[ERR_DLOPEN_FAILED] Error: broken binding');
});

test('keeps a missing loader summary short without hiding a deeper failure', async () => {
  const reason = "Cannot find module 'missing-loader'";
  const binding = Object.assign(new Error('broken binding'), {
    code: 'ERR_DLOPEN_FAILED',
  });
  const cause = Object.assign(
    new Error(`${reason}\nRequire stack:\n- /config.js`, {cause: binding}),
    {code: 'MODULE_NOT_FOUND'},
  );
  const error = new Error(
    `Could not find the config loader\n  Error: ${reason}`,
    {cause},
  );

  const output = await reportError(error);

  expect(output.match(/Cannot find module/g)).toHaveLength(1);
  expect(output).not.toContain('Require stack');
  expect(output).toContain('[ERR_DLOPEN_FAILED] Error: broken binding');
});

test('prints a missing module when the parent only mentions a similar error', async () => {
  const reason = "Cannot find module 'binding'";
  const cause = Object.assign(
    new Error(`${reason}\nRequire stack:\n- /index.js`),
    {code: 'MODULE_NOT_FOUND'},
  );
  const error = new Error(
    `Cannot find native binding\n  Error: ${reason} elsewhere`,
    {cause},
  );

  const output = await reportError(error);

  expect(output).toContain(`[MODULE_NOT_FOUND] Error: ${reason}`);
  expect(output).toContain('Require stack');
});

test('does not read a message getter to check for a missing module summary', async () => {
  const get = jest.fn(() => {
    throw new Error('unexpected getter');
  });
  const cause = Object.assign(new Error('missing binding'), {
    code: 'MODULE_NOT_FOUND',
  });
  const error = new Error('bad config', {cause});
  error.stack = 'Error: bad config';
  Object.defineProperty(error, 'message', {get});

  expect(await reportError(error)).toContain(
    '[MODULE_NOT_FOUND] Error: missing binding',
  );
  expect(get).not.toHaveBeenCalled();
});

test('does not invoke a cause getter while reporting an error', async () => {
  const get = jest.fn(() => {
    throw new Error('unexpected getter');
  });
  const error = Object.defineProperty(new Error('bad config'), 'cause', {get});

  expect(await reportError(error)).toContain(error.message);
  expect(get).not.toHaveBeenCalled();
});
