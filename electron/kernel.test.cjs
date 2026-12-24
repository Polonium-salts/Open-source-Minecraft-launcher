const test = require('node:test');
const assert = require('node:assert/strict');
const { createDesktopKernel } = require('./kernel.cjs');

function fixture() {
  const calls = [];
  const channels = new Map();
  const ctx = createDesktopKernel({
    native: {
      start: () => { calls.push('start'); },
      invoke: (command, args) => { calls.push(command); return args; },
      stop: () => { calls.push('stop'); },
    },
    ipcMain: {
      handle(channel, fn) {
        assert(!channels.has(channel));
        channels.set(channel, fn);
      },
      removeHandler(channel) { channels.delete(channel); },
    },
    trusted(event) {
      if (!event.trusted) throw new Error('untrusted');
    },
    getDeveloperOptions: () => ({ devToolsEnabled: false }),
    getWindow: () => ({ isMaximized: () => true }),
  });
  return { ctx, calls, channels };
}

test('desktop plugins dispatch trusted commands and dispose IPC with the native process', async () => {
  const { ctx, channels, calls } = fixture();
  await ctx.start();
  assert.equal(channels.size, 3);
  const invoke = channels.get('core:invoke');
  const event = { trusted: true };
  assert.throws(() => invoke({}, 'get_system_info'), /untrusted/);
  await assert.rejects(invoke(event, 'transfer_release_asset'), /无效/);
  await assert.rejects(invoke(event, 'open_url', { url: 'file:///example' }), /http/);
  assert.deepEqual(await invoke(event, 'get_developer_options'), { devToolsEnabled: false });
  assert.equal(channels.get('window:action')(event, 'isMaximized'), true);
  assert.deepEqual(await invoke(event, 'get_system_info', { probe: 1 }), { probe: 1 });
  await ctx.stop();
  assert.equal(channels.size, 0);
  assert.deepEqual(calls, ['start', 'get_system_info', 'stop']);
});

test('desktop plugin disposal removes only the commands owned by its scope', async () => {
  const { ctx } = fixture();
  await ctx.start();
  const fork = ctx.plugin({
    name: 'test-command', inject: ['desktopCommands'],
    apply(scope) { scope.desktopCommands.register(scope, { probe: () => 7 }); },
  });
  assert.equal(await ctx.desktopCommands.invoke('probe'), 7);
  fork.dispose();
  assert(!ctx.desktopCommands.handlers.has('probe'));
  assert(ctx.desktopCommands.handlers.has('open_folder'));
  await ctx.stop();
});
