import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.enableCors({
    origin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173',
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // Serve generated render images + exported PDFs statically.
  app.useStaticAssets(join(process.cwd(), 'storage'), { prefix: '/static' });

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  console.log(`AI Channel Letters backend running on http://localhost:${port}`);
}
bootstrap();
