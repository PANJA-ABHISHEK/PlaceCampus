import * as dotenv from 'dotenv';
import { resolve } from 'path';
dotenv.config({ path: resolve(process.cwd(), '../../.env') });
dotenv.config({ path: resolve(process.cwd(), '.env') });

import { configureMongoDns } from './config/dns.config.js';
configureMongoDns();

import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module.js';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter.js';
import { registerRootRoutes } from './common/root-routes.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  // ── Security ──
  app.use(helmet());
  app.use(cookieParser());
  app.useGlobalFilters(new GlobalExceptionFilter());

  // ── CORS ──
  const frontendUrl = configService.get<string>(
    'FRONTEND_URL',
    'http://localhost:3000',
  );
  const additionalFrontendUrls = configService
    .get<string>('FRONTEND_URLS', '')
    .split(',')
    .map((url) => url.trim())
    .filter(Boolean);
  const allowedFrontendUrls = new Set([frontendUrl, ...additionalFrontendUrls]);
  const isLocalDevelopmentOrigin = (origin: string) => {
    try {
      const parsedOrigin = new URL(origin);
      return (
        ['http:', 'https:'].includes(parsedOrigin.protocol) &&
        ['localhost', '127.0.0.1', '[::1]'].includes(parsedOrigin.hostname)
      );
    } catch {
      return false;
    }
  };

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void,
    ) => {
      const isAllowed =
        !origin ||
        allowedFrontendUrls.has(origin) ||
        (process.env.NODE_ENV !== 'production' &&
          isLocalDevelopmentOrigin(origin));

      callback(
        isAllowed ? null : new Error('Origin is not allowed by CORS'),
        isAllowed,
      );
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  // ── Root + health routes (outside the api/v1 prefix) ──
  registerRootRoutes(app);

  // ── Global Prefix ──
  app.setGlobalPrefix('api/v1');

  // ── Validation Pipe ──
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // ── Swagger / OpenAPI ──
  const swaggerConfig = new DocumentBuilder()
    .setTitle('PlaceCampus API')
    .setDescription('Unified Placement & Student Readiness Platform API')
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'Authorization',
        description: 'Enter your JWT token',
        in: 'header',
      },
      'access-token',
    )
    .addTag('auth', 'Authentication endpoints')
    .addTag('users', 'User management endpoints')
    .addTag('health', 'Health check')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
    },
  });

  // ── Start ──
  const port = configService.get<number>('PORT', 4000);
  await app.listen(port, '0.0.0.0');

  console.log(`🚀 PlaceCampus API running on http://localhost:${port}`);
  console.log(`📖 Swagger docs at http://localhost:${port}/api/docs`);
}

await bootstrap();
