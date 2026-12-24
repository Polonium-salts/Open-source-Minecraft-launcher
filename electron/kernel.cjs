"use strict";

const { Context, Service } = require('@cordisjs/core');
const { openDirectory, validateGameDirectory } = require("./storage.cjs");
const updater = require('./updater.cjs');

// Privileged services live only in the main process. Renderer extensions
// receive neither this Context nor the native transport.
class DesktopCommands extends Service {
  constructor(ctx) {
    super(ctx, 'desktopCommands', true);
    this.handlers = new Map();
  }

  register(owner, handlers) {
    const entries = Object.entries(handlers);
    for (const [name] of entries) {
      if (this.handlers.has(name)) throw new Error('重复的桌面命令 ' + name);
    }
    owner.effect(() => {
      for (const [name, fn] of entries) this.handlers.set(name, fn);
      return () => {
        for (const [name] of entries) this.handlers.delete(name);
      };
    });
  }

  async invoke(command, args) {
    if (typeof command !== 'string' || command === 'transfer_release_asset') {
      throw new Error('无效的下载请求');
    }
    const handler = this.handlers.get(command);
    return handler ? handler(args) : this.ctx.nativeCore.invoke(command, args);
  }
}
DesktopCommands.inject = ['nativeCore'];

function createDesktopKernel(host) {
  const ctx = new Context({ name: 'launcher-desktop' });
  ctx.plugin({
    name: 'native-core',
    apply(scope) {
      scope.provide('nativeCore');
      scope.set('nativeCore', { invoke: host.native.invoke });
      scope.on('ready', () => host.native.start());
      scope.on('dispose', () => host.native.stop());
    },
  });
  ctx.plugin(DesktopCommands);
  ctx.plugin({
    name: 'desktop-shell',
    inject: ['desktopCommands'],
    apply(scope) {
      scope.desktopCommands.register(scope, {
        get_electron_chromium_profile: host.getElectronChromiumProfile,
        open_login_window: args => host.openLogin(args?.url),
        close_login_window: host.closeLogin,
        open_url(args) {
          const url = new URL(args?.url);
          if (!['http:', 'https:'].includes(url.protocol)) throw new Error('仅支持打开 http/https 链接');
          return host.shell.openExternal(url.href);
        },
        open_folder: args => openDirectory(host.shell, args?.path),
        open_data_dir: args => openDirectory(host.shell, args?.path),
        storage_layout: () => host.storage,
        validate_game_directory: args => validateGameDirectory(host.storage, args?.path),
      });
    },
  });
  ctx.plugin({
    name: 'developer-tools',
    inject: ['desktopCommands'],
    apply(scope) {
      scope.desktopCommands.register(scope, {
        configure_developer_options: host.applyDeveloperOptions,
        get_developer_options: host.getDeveloperOptions,
      });
    },
  });
  ctx.plugin({
    name: 'release-updates',
    inject: ['desktopCommands', 'nativeCore'],
    apply(scope) {
      scope.desktopCommands.register(scope, {
        check_app_update: () => updater.checkForUpdate(),
        install_app_update: args => updater.installUpdate(args?.path),
        download_app_update: args => updater.downloadUpdate(
          args?.asset,
          progress => {
            const win = host.getWindow();
            if (win && !win.isDestroyed()) win.webContents.send('core:event', 'update:progress', progress);
          },
          Boolean(args?.force),
          request => scope.nativeCore.invoke('transfer_release_asset', request),
        ),
      });
    },
  });
  ctx.plugin({
    name: 'desktop-ipc',
    inject: ['desktopCommands'],
    apply(scope) {
      const { ipcMain, getWindow, dialog } = host;
      function handle(channel, listener) {
        scope.effect(() => {
          ipcMain.handle(channel, (event, ...args) => {
            host.trusted(event);
            return listener(event, ...args);
          });
          return () => ipcMain.removeHandler(channel);
        });
      }
      handle('core:invoke', (_event, command, args) => scope.desktopCommands.invoke(command, args));
      handle('dialog:open', async (event, options = {}) => {
        const properties = [options.directory ? 'openDirectory' : 'openFile'];
        if (options.multiple) properties.push('multiSelections');
        const result = await dialog.showOpenDialog(getWindow(), {
          title: options.title,
          defaultPath: options.defaultPath,
          filters: options.filters,
          properties,
        });
        return result.canceled ? null : options.multiple ? result.filePaths : result.filePaths[0] || null;
      });

      handle('window:action', (event, action) => {
        switch (action) {
          case 'close':
            return getWindow().close();
          case 'hide':
            return getWindow().hide();
          case 'show':
            return getWindow().show();
          case 'setFocus':
            return getWindow().focus();
          case 'minimize':
            return getWindow().minimize();
          case 'isMaximized':
            return getWindow().isMaximized();
          case 'toggleMaximize':
            return getWindow().isMaximized() ? getWindow().unmaximize() : getWindow().maximize();
          default:
            throw new Error('Unknown window action');
        }
      });
    },
  });
  return ctx;
}

module.exports = { createDesktopKernel };
