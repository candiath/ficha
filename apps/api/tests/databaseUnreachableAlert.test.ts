import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DATABASE_ALERT_INTERVAL_MS,
  createDatabaseUnreachableAlert,
} from '../src/lib/databaseUnreachableAlert';
import { errorHandler } from '../src/middlewares/errorHandler';

const alert = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/databaseUnreachableAlert', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/lib/databaseUnreachableAlert')>()),
  alertDatabaseUnreachable: alert,
}));

describe('createDatabaseUnreachableAlert', () => {
  it('raises on the first failure, then at most once an hour', () => {
    const raise = vi.fn(() => Promise.resolve());
    let now = 1_000_000;
    const fire = createDatabaseUnreachableAlert({ raise, now: () => now });

    fire();
    now += 1;
    fire();
    now += DATABASE_ALERT_INTERVAL_MS - 2;
    fire();
    expect(raise).toHaveBeenCalledTimes(1);
    expect(raise).toHaveBeenCalledWith('DATABASE_UNREACHABLE');

    now += 1;
    fire();
    expect(raise).toHaveBeenCalledTimes(2);
  });
});

describe('errorHandler on a database connection error', () => {
  afterEach(() => {
    alert.mockClear();
    vi.restoreAllMocks();
  });

  function handle(err: unknown) {
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    errorHandler(err, {} as Request, { status } as unknown as Response, vi.fn() as NextFunction);
    return status;
  }

  it.each(['P1000', 'P1001', 'P1002', 'P1008', 'P1017'])('alerts on %s and answers 503', (code) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const err = new Prisma.PrismaClientKnownRequestError('x', { code, clientVersion: 'test' });

    expect(handle(err)).toHaveBeenCalledWith(503);
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it('alerts when the client cannot start', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(handle(new Prisma.PrismaClientInitializationError('x', 'test'))).toHaveBeenCalledWith(503);
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it('does not alert on any other Prisma error', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const err = new Prisma.PrismaClientKnownRequestError('x', { code: 'P2002', clientVersion: 'test' });

    expect(handle(err)).toHaveBeenCalledWith(500);
    expect(alert).not.toHaveBeenCalled();
  });
});
