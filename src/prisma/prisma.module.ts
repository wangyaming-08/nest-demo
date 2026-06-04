import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

// @Global() 装饰器表示这个模块是全局模块，导入一次后在整个应用中都可以使用 PrismaService，无需在其他模块重复导入 PrismaModule
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService], // 导出 PrismaService 以便其他模块可以使用
})
export class PrismaModule {}
