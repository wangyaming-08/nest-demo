import { Body, Controller, Post, Res } from '@nestjs/common';
import { ModelsService } from './models.service';
import type { Response } from 'express';

@Controller('models')
export class ModelsController {
  constructor(private readonly modelsService: ModelsService) {}

  @Post('chat')
  sendMessage(@Body() { message }: { message: string }) {
    return this.modelsService.sendMessage(message);
  }

  @Post('chat-system')
  systemChat(@Body() { system, message }: { system: string; message: string }) {
    return this.modelsService.systemChat(system, message);
  }

  // 流式输出内容
  @Post('chatStream')
  chatStream(@Body() { message }: { message: string }, @Res() res: Response) {
    return this.modelsService.chatStream(message, res);
  }

  @Post('chat-parser')
  chatWithParser(@Body() body: { message: string }) {
    return this.modelsService.chatWithParser(body.message);
  }
}
