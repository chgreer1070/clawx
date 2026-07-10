import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IncomingMessage, ServerResponse } from 'http';
import type { GatewayManager } from '@electron/gateway/manager';

const assignChannelToAgentMock = vi.fn();
const clearAllBindingsForChannelMock = vi.fn();
const deleteChannelConfigMock = vi.fn();
const getChannelFormValuesMock = vi.fn();
const listConfiguredChannelsMock = vi.fn();
const parseJsonBodyMock = vi.fn();
const saveChannelConfigMock = vi.fn();
const sendJsonMock = vi.fn();
const setChannelEnabledMock = vi.fn();
const validateChannelConfigMock = vi.fn();
const validateChannelCredentialsMock = vi.fn();
const whatsappStartMock = vi.fn();
const whatsappStopMock = vi.fn();

vi.mock('electron', () => ({
  app: {
    getAppPath: () => '/app',
    isPackaged: false,
  },
}));

vi.mock('node:fs', () => ({
  cpSync: vi.fn(),
  default: {
    cpSync: vi.fn(),
    existsSync: vi.fn(() => true),
    mkdirSync: vi.fn(),
    readFileSync: vi.fn(() => '{"version":"1.0.0"}'),
    rmSync: vi.fn(),
  },
  existsSync: vi.fn(() => true),
  mkdirSync: vi.fn(),
  readFileSync: vi.fn(() => '{"version":"1.0.0"}'),
  rmSync: vi.fn(),
}));

vi.mock('@electron/api/route-utils', () => ({
  parseJsonBody: (...args: unknown[]) => parseJsonBodyMock(...args),
  sendJson: (...args: unknown[]) => sendJsonMock(...args),
}));

vi.mock('@electron/utils/agent-config', () => ({
  assignChannelToAgent: (...args: unknown[]) => assignChannelToAgentMock(...args),
  clearAllBindingsForChannel: (...args: unknown[]) => clearAllBindingsForChannelMock(...args),
}));

vi.mock('@electron/utils/channel-config', () => ({
  deleteChannelConfig: (...args: unknown[]) => deleteChannelConfigMock(...args),
  getChannelFormValues: (...args: unknown[]) => getChannelFormValuesMock(...args),
  listConfiguredChannels: (...args: unknown[]) => listConfiguredChannelsMock(...args),
  saveChannelConfig: (...args: unknown[]) => saveChannelConfigMock(...args),
  setChannelEnabled: (...args: unknown[]) => setChannelEnabledMock(...args),
  validateChannelConfig: (...args: unknown[]) => validateChannelConfigMock(...args),
  validateChannelCredentials: (...args: unknown[]) => validateChannelCredentialsMock(...args),
}));

vi.mock('@electron/utils/whatsapp-login', () => ({
  whatsAppLoginManager: {
    start: (...args: unknown[]) => whatsappStartMock(...args),
    stop: (...args: unknown[]) => whatsappStopMock(...args),
  },
}));

function createGateway(state: 'running' | 'stopped' = 'running'): Pick<GatewayManager, 'debouncedReload' | 'debouncedRestart' | 'getStatus'> {
  return {
    debouncedReload: vi.fn(),
    debouncedRestart: vi.fn(),
    getStatus: vi.fn(() => ({ state } as ReturnType<GatewayManager['getStatus']>)),
  };
}

describe('handleChannelRoutes', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getChannelFormValuesMock.mockResolvedValue({});
    saveChannelConfigMock.mockResolvedValue(undefined);
    assignChannelToAgentMock.mockResolvedValue(undefined);
  });

  it('fully restarts the gateway after changed Feishu credentials are saved', async () => {
    parseJsonBodyMock.mockResolvedValueOnce({
      accountId: 'agent-a',
      channelType: 'feishu',
      config: { appId: 'bot-a', appSecret: 'secret-a' },
    });
    const gateway = createGateway('running');
    const { handleChannelRoutes } = await import('@electron/api/routes/channels');

    const handled = await handleChannelRoutes(
      { method: 'POST' } as IncomingMessage,
      {} as ServerResponse,
      new URL('http://127.0.0.1:3210/api/channels/config'),
      { gatewayManager: gateway } as never,
    );

    expect(handled).toBe(true);
    expect(saveChannelConfigMock).toHaveBeenCalledWith('feishu', { appId: 'bot-a', appSecret: 'secret-a' }, 'agent-a');
    expect(gateway.debouncedRestart).toHaveBeenCalledTimes(1);
    expect(gateway.debouncedReload).not.toHaveBeenCalled();
    expect(sendJsonMock).toHaveBeenCalledWith(expect.anything(), 200, { success: true });
  });

  it('keeps reload-first behavior for channels without long-lived connections', async () => {
    parseJsonBodyMock.mockResolvedValueOnce({
      accountId: 'agent-a',
      channelType: 'telegram',
      config: { token: 'token-a' },
    });
    const gateway = createGateway('running');
    const { handleChannelRoutes } = await import('@electron/api/routes/channels');

    const handled = await handleChannelRoutes(
      { method: 'POST' } as IncomingMessage,
      {} as ServerResponse,
      new URL('http://127.0.0.1:3210/api/channels/config'),
      { gatewayManager: gateway } as never,
    );

    expect(handled).toBe(true);
    expect(gateway.debouncedReload).toHaveBeenCalledTimes(1);
    expect(gateway.debouncedRestart).not.toHaveBeenCalled();
  });
});
