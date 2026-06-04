import { Module } from '@nestjs/common';
import { UserController } from './user.controller';
import { UserService } from './user.service';

@Module({
  controllers: [UserController], // 当前模块包含的控制器集合
  providers: [UserService],
  exports: [UserService],
})
export class UserModule {}
