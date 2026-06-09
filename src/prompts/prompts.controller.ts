import { Controller, Post, Body } from '@nestjs/common';
import { PromptsService } from './prompts.service';

@Controller('prompts')
export class PromptsController {
  constructor(private readonly promptsService: PromptsService) {}

  @Post('translate')
  translate(
    @Body() { text, targetLanguage }: { text: string; targetLanguage: string },
  ) {
    return this.promptsService.translate(text, targetLanguage);
  }

  @Post('summary')
  summary(@Body() { text, maxNum }: { text: string; maxNum: number }) {
    return this.promptsService.summary(text, maxNum);
  }

  @Post('classif')
  classif(@Body() body: { text: string }) {
    return this.promptsService.classif(body.text);
  }
  @Post('codeReview')
  codeReview(@Body() body: { code: string; language: string }) {
    return this.promptsService.codeReview(body.code, body.language);
  }
}
