import { Logger } from '@nestjs/common'
import { Telegraf } from 'telegraf'

import { TelegramPollingService } from './telegram-polling.service'

jest.mock('nestjs-telegraf', () => ({ InjectBot: () => () => undefined }))

describe('Telegram polling isolation', () => {
  const pending = () => new Promise<void>(() => undefined)
  let launch: jest.Mock
  let service: TelegramPollingService

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['performance'] })
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    launch = jest.fn().mockImplementation(pending)
    service = new TelegramPollingService({ launch } as unknown as Telegraf)
  })

  afterEach(() => {
    service?.onModuleDestroy()
    jest.useRealTimers()
    jest.restoreAllMocks()
  })

  it('lets HTTP startup finish while Telegram is unreachable, without overlapping launches', () => {
    expect(service.onApplicationBootstrap()).toBeUndefined()
    jest.advanceTimersByTime(60000)

    expect(launch).toHaveBeenCalledTimes(1)
  })

  it('retries a rejected launch once after ten seconds without logging credential-bearing URLs', async () => {
    const error = Object.assign(new Error('https://api.telegram.org/botTEST-SECRET/getMe'), { code: 'ETIMEDOUT' })
    launch.mockRejectedValueOnce(error)
    service.onApplicationBootstrap()
    await Promise.resolve()

    jest.advanceTimersByTime(9999)
    expect(launch).toHaveBeenCalledTimes(1)
    jest.advanceTimersByTime(1)
    expect(launch).toHaveBeenCalledTimes(2)
    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      'Telegram launch failed (ETIMEDOUT); retrying in 10 seconds',
    )
  })

  it('cancels a scheduled retry during shutdown', async () => {
    launch.mockRejectedValueOnce(new Error('Network unavailable'))
    service.onApplicationBootstrap()
    await Promise.resolve()
    service.onModuleDestroy()
    jest.advanceTimersByTime(30000)

    expect(launch).toHaveBeenCalledTimes(1)
  })

  it('does not restart polling when an in-flight launch fails after shutdown', async () => {
    let reject: (error: Error) => void
    launch.mockImplementation(() => new Promise<void>((_, fail) => { reject = fail }))
    service.onApplicationBootstrap()
    service.onModuleDestroy()
    reject(new Error('Connection closed'))
    await Promise.resolve()
    jest.advanceTimersByTime(30000)

    expect(launch).toHaveBeenCalledTimes(1)
    expect(Logger.prototype.warn).not.toHaveBeenCalled()
  })
})
