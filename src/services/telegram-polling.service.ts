import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common'
import { InjectBot } from 'nestjs-telegraf'
import { Telegraf } from 'telegraf'

@Injectable()
export class TelegramPollingService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(TelegramPollingService.name)
  private stopped = false
  private retryTimer?: ReturnType<typeof setTimeout>

  constructor(@InjectBot() private readonly bot: Telegraf) {}

  onApplicationBootstrap() {
    this.launch()
  }

  private launch() {
    // nestjs-telegraf 2.7 starts polling without handling launch rejections.
    void this.bot.launch().catch((error) => {
      if (this.stopped) return

      this.logger.warn(`Telegram launch failed (${error?.code ?? error?.name ?? 'unknown'}); retrying in 10 seconds`)
      this.retryTimer = setTimeout(() => this.launch(), 10000)
    })
  }

  onModuleDestroy() {
    this.stopped = true
    clearTimeout(this.retryTimer)
  }
}
