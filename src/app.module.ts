import { MiddlewareConsumer, Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { ScheduleModule } from '@nestjs/schedule'
import * as cors from 'cors'
import { TelegrafModule } from 'nestjs-telegraf'
import * as LocalSession from 'telegraf-session-local'

import { isProduction } from './env'
import {
  CategoryModule,
  CategoryWhitelistModule,
  CustomConfigModule,
  CustomizationModule,
  FavoriteModule,
  FileModule,
  TransactionModule,
  UserModule,
} from './modules'
import { GameModule } from './modules/games'
import { HealthcheckModule } from './modules/healtcheck'
import { PaymentProvidersModule } from './modules/payment-providers'
import { WalletModule } from './modules/wallet'
import { MainSceneModule, WishSceneModule } from './scenes'
import { FavoriteSceneModule } from './scenes/favorite/favorite.scene.module'
import { GamesSceneModule } from './scenes/games/games.scene.module'
import { FirestoreModule, TonConnectModule } from './services'
import { BucketModule } from './services/bucket'
import { TelegramPollingService } from './services/telegram-polling.service'

const session = new LocalSession({ database: process.env.SESSION_DB_PATH || 'sessions.json' })

@Module({
  imports: [
    UserModule,
    ScheduleModule.forRoot(),
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: isProduction ? '.env' : '.env.stage',
    }),
    FirestoreModule.forRoot({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        keyFilename: configService.get<string>('SA_KEY'),
      }),
      inject: [ConfigService],
    }),
    TelegrafModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        token: configService.get<string>('TELEGRAM_BOT_KEY'),
        launchOptions: false,
        middlewares: [session.middleware()],
      }),
      inject: [ConfigService],
    }),
    BucketModule.forRoot({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        projectId: configService.get<string>('FIREBASE_PROJECT_ID'),
        keyFilename: configService.get<string>('SA_KEY'),
      }),
      inject: [ConfigService],
    }),
    MainSceneModule,
    WishSceneModule,
    FavoriteSceneModule,
    FileModule,
    CustomConfigModule,
    CategoryModule,
    FavoriteModule,
    CustomizationModule,
    CategoryWhitelistModule,
    GameModule,
    GamesSceneModule,
    TransactionModule,
    TonConnectModule.forRoot(),
    HealthcheckModule,
    WalletModule,
    PaymentProvidersModule,
  ],
  controllers: [],
  providers: [TelegramPollingService],
})
export class AppModule {
  constructor(private readonly configService: ConfigService) {}

  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(
        cors({
          origin: this.configService.get<string>('MINI_APP_URL'),
          credentials: true,
        }),
      )
      .forRoutes('*')
  }
}
