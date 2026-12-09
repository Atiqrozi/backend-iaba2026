import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AuditInterceptor } from './common/audit.interceptor';
import { ApiExceptionFilter } from './common/api-exception.filter';
import { ResponseInterceptor } from './common/response.interceptor';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  const config = app.get(ConfigService);
  const prefix = config.get<string>('API_PREFIX', 'api/v1');
  const corsOrigins = config.get<string>('CORS_ORIGINS')?.trim()
    || config.get<string>('FRONTEND_URL', 'http://localhost:3000');

  app.use(helmet());
  app.enableCors({
    origin: corsOrigins.split(',').map((value) => value.trim()).filter(Boolean),
    credentials: true,
  });
  app.setGlobalPrefix(prefix);
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  }));
  app.useGlobalFilters(new ApiExceptionFilter());
  app.useGlobalInterceptors(app.get(AuditInterceptor), new ResponseInterceptor());

  if (config.get<string>('SWAGGER_ENABLED', 'true') === 'true' && config.get<string>('NODE_ENV') !== 'production') {
    const document = SwaggerModule.createDocument(app, new DocumentBuilder()
      .setTitle(config.get<string>('APP_NAME', 'Road To IABA East Java Chapter'))
      .setDescription('Guest management, invitations, QR check-in, and reporting API')
      .setVersion('1.0')
      .addBearerAuth()
      .build());
    SwaggerModule.setup(`${prefix}/docs`, app, document);
  }

  const port = config.get<number>('PORT', 3000);
  await app.listen(port);
}

void bootstrap();
