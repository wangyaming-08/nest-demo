import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  // 使用工厂函数创建NestJS应用实例，传入根模块AppModule
  const app = await NestFactory.create(AppModule);
  await app.listen(process.env.PORT ?? 3003);
}
bootstrap();
