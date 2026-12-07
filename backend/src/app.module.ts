import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { SkipThrottle, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

import { EventsModule } from './common/events/events.module';
import { MailModule } from './common/mail/mail.module';
import { StorageModule } from './common/storage/storage.module';
import { AdminModule } from './modules/admin/admin.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { BiteshipModule } from './modules/biteship/biteship.module';
import { CartModule } from './modules/cart/cart.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PaymentModule } from './modules/payment/payment.module';
import { ProfileModule } from './modules/profile/profile.module';
import { PublicModule } from './modules/public/public.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { SettingsModule } from './modules/settings/settings.module';
import { ShippingModule } from './modules/shipping/shipping.module';
import { PrismaModule } from './prisma/prisma.module';

@Controller()
export class HealthController {
  @Get()
  @SkipThrottle()
  health() {
    return { status: 'ok', service: 'DapoerDjawa Local API' };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => [
        {
          ttl: 60000,
          limit: Number(cfg.get<string>('THROTTLE_LIMIT', '300')) || 300,
        },
      ],
    }),
    PrismaModule,
    MailModule,
    EventsModule,
    StorageModule,
    AuditModule,
    AuthModule,
    PublicModule,
    ProfileModule,
    CartModule,
    ReviewsModule,
    AdminModule,
    AnalyticsModule,
    BiteshipModule,
    OrdersModule,
    PaymentModule,
    SettingsModule,
    ShippingModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
