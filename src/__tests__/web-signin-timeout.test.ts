/**
 * @jest-environment jsdom
 */

import {
  cancelFn,
  farFutureExp,
  fireCredential,
  fireMoment,
  flushAsync,
  loadModule,
  makeJwt,
  setupGisHarness,
} from './helpers/gisHarness';

setupGisHarness();

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const PENDING = Symbol('pending');
const stateOf = (p: Promise<unknown>) =>
  Promise.race([p.then(() => 'resolved', () => 'rejected'), wait(0).then(() => PENDING)]);

const jwt = () => makeJwt({ sub: 'u1', email: 'jane@example.com', exp: farFutureExp });

describe('signIn timeoutMs (web)', () => {
  it('rejects with ERR_TIMEOUT when the prompt never settles', async () => {
    const mod = loadModule();
    mod.configure({ webClientId: 'web.apps.googleusercontent.com' });
    const pending = mod.signIn({ timeoutMs: 30 });
    await expect(pending).rejects.toMatchObject({ code: 'ERR_TIMEOUT' });
  });

  it('cancels the GIS prompt when it times out', async () => {
    const mod = loadModule();
    mod.configure({ webClientId: 'web.apps.googleusercontent.com' });
    await expect(mod.signIn({ timeoutMs: 30 })).rejects.toMatchObject({ code: 'ERR_TIMEOUT' });
    expect(cancelFn).toHaveBeenCalledTimes(1);
  });

  it('ignores a credential that arrives after the timeout', async () => {
    const mod = loadModule();
    mod.configure({ webClientId: 'web.apps.googleusercontent.com' });
    const pending = mod.signIn({ timeoutMs: 30 });
    await expect(pending).rejects.toMatchObject({ code: 'ERR_TIMEOUT' });
    fireCredential(jwt());
    expect(await mod.getCurrentUser()).toBeNull();
  });

  it('resolves normally when the credential arrives in time, and does not cancel later', async () => {
    const mod = loadModule();
    mod.configure({ webClientId: 'web.apps.googleusercontent.com' });
    const pending = mod.signIn({ timeoutMs: 40 });
    await flushAsync();
    const token = jwt();
    fireCredential(token);
    await expect(pending).resolves.toMatchObject({ idToken: token });
    await wait(60);
    expect(cancelFn).not.toHaveBeenCalled();
  });

  it('a dismissal before the timeout wins and clears the timer', async () => {
    const mod = loadModule();
    mod.configure({ webClientId: 'web.apps.googleusercontent.com' });
    const pending = mod.signIn({ timeoutMs: 40 });
    await flushAsync();
    fireMoment((n) => {
      n.isDismissedMoment = () => true;
      n.getDismissedReason = () => 'user_cancel';
    });
    await expect(pending).rejects.toMatchObject({ code: 'ERR_SIGN_IN_CANCELLED' });
    await wait(60);
    expect(cancelFn).not.toHaveBeenCalled();
  });

  it('stays pending without timeoutMs (no default timeout)', async () => {
    const mod = loadModule();
    mod.configure({ webClientId: 'web.apps.googleusercontent.com' });
    const pending = mod.signIn({});
    await wait(60);
    expect(await stateOf(pending)).toBe(PENDING);
  });

  it.each([0, -5, Number.NaN])('treats timeoutMs=%p as no timeout', async (timeoutMs) => {
    const mod = loadModule();
    mod.configure({ webClientId: 'web.apps.googleusercontent.com' });
    const pending = mod.signIn({ timeoutMs });
    await wait(40);
    expect(await stateOf(pending)).toBe(PENDING);
  });
});
