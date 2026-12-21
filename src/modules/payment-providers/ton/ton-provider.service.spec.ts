import { Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { mnemonicToWalletKey } from '@ton/crypto'

import { CustomConfigService } from '../../config'
import { TonProviderService } from './ton-provider.service'

jest.mock('@ton/crypto', () => ({ ...jest.requireActual('@ton/crypto'), mnemonicToWalletKey: jest.fn() }))
jest.mock('src/entities', () => ({ TransactionStatus: {} }), { virtual: true })
jest.mock('src/errors', () => ({ ERROR_CODES: {} }), { virtual: true })
jest.mock('src/helpers', () => ({ truncate: jest.fn() }), { virtual: true })
jest.mock('../../config', () => ({ CustomConfigService: class {} }))

const flush = () => new Promise<void>((resolve) => setImmediate(resolve))

describe('TON startup isolation', () => {
  const deriveKey = mnemonicToWalletKey as jest.Mock

  function createService(mnemonic?: string) {
    return new TonProviderService(
      { testnetEnabled: false } as CustomConfigService,
      {
        get: (name: string) => (name === 'TON_WITHDRAWAL_MNEMONIC' ? mnemonic : undefined),
      } as ConfigService,
    )
  }

  beforeEach(() => {
    deriveKey.mockReset().mockResolvedValue({ publicKey: Buffer.alloc(32), secretKey: Buffer.alloc(64) })
  })

  afterEach(() => jest.restoreAllMocks())

  it('initializes the wallet without contacting an unavailable TON RPC', async () => {
    const seqno = jest
      .spyOn(TonProviderService.prototype, 'getSeqnoForWithdrawalWallet')
      .mockRejectedValue(new Error('TON RPC unavailable'))

    createService('test-only mocked mnemonic')
    await flush()

    expect(deriveKey).toHaveBeenCalledTimes(1)
    expect(seqno).not.toHaveBeenCalled()
  })

  it('supports startup without an optional withdrawal mnemonic', async () => {
    createService()
    await flush()

    expect(deriveKey).not.toHaveBeenCalled()
  })

  it('handles local wallet initialization rejection without an unhandled promise', async () => {
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined)
    deriveKey.mockRejectedValue(new Error('Invalid test wallet configuration'))

    createService('test-only mocked mnemonic')
    await flush()

    expect(log).toHaveBeenCalledWith(
      'Withdrawal wallet initialization failed',
      'Invalid test wallet configuration',
    )
  })

  it('still rejects failed live seqno checks used before transfers', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined)
    const service = createService()
    const failure = new Error('TON RPC unavailable')
    ;(service as any).client.open = jest.fn().mockReturnValue({ getSeqno: () => Promise.reject(failure) })

    await expect(service.getSeqnoForWithdrawalWallet()).rejects.toBe(failure)
  })
})
