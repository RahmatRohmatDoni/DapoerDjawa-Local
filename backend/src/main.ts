import * as path from 'node:path';
import * as compression from 'compression';
import * as cookieParser from 'cookie-parser';

import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';

import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  const cfg = app.get(ConfigService);

  const trustProxy = Number(cfg.get<string>('TRUST_PROXY', '0')) || 0;
  if (trustProxy > 0) {
    app.set('trust proxy', trustProxy);
  }

  const allowedOrigins = cfg
    .get<string>('FRONTEND_URL', 'http://localhost:3000,http://127.0.0.1:3000')
    .split(',')
    .map((url) => url.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  app.enableCors({
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  const enableHsts = cfg.get<string>('ENABLE_HSTS') === 'true';
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      hsts: enableHsts
        ? {
            maxAge: 63072000,
            includeSubDomains: true,
            preload: true,
          }
        : false,
    }),
  );

  app.useBodyParser('json', { limit: '1mb' });
  app.useBodyParser('urlencoded', { limit: '1mb', extended: true });
  app.use(cookieParser());
  app.use(compression());

  const uploadDirCfg = cfg.get<string>('UPLOAD_DIR', 'uploads');
  const uploadDir = path.isAbsolute(uploadDirCfg) ? uploadDirCfg : path.resolve(process.cwd(), uploadDirCfg);
  app.useStaticAssets(uploadDir, { prefix: '/uploads/' });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  if (cfg.get<string>('ENABLE_SWAGGER') === 'true') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('DapoerDjawa API (Local)')
      .setDescription('REST API lokal DapoerDjawa berbasis PostgreSQL Native + Prisma')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  app.enableShutdownHooks();
  const port = Number(cfg.get<string>('PORT')) || 3001;
  await app.listen(port);
}

bootstrap();
