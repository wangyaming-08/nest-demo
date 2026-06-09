import { Body, Controller, Post } from '@nestjs/common';
import { ChainsService } from './chains.service';

@Controller('chains')
export class ChainsController {
  constructor(private readonly chainsService: ChainsService) {}

  @Post('polish')
  createPost(@Body() body: { text: string }) {
    return this.chainsService.createPost(body.text);
  }

  /**
   * 根据关键词keywords 还有 文章风格 style生成一篇博客
   */
  @Post('blog')
  createBlog(@Body() body: { keywords: string; style: string }) {
    return this.chainsService.createBlog(body.keywords, body.style);
  }
  /**
   * 条件筛选
   */
  @Post('route')
  chainRouter(@Body() body: { question: string }) {
    return this.chainsService.chainRouter(body.question);
  }
}
