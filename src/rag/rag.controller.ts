import { Controller, Post, Body } from '@nestjs/common';
import { RagService } from './rag.service';

@Controller('rag')
export class RagController {
  constructor(private readonly ragService: RagService) {}

  /**
   * 加载文档到向量库
   */
  @Post('load')
  loadDocuments(
    @Body()
    body: {
      documents: { id: string; content: string; source?: string }[];
    },
  ) {
    return this.ragService.loadDocuments(body.documents);
  }
  /**
   * 纯向量查询
   */
  @Post('serch-pure-vector')
  serchPureVector(@Body() body: { query: string; topK?: number }) {
    return this.ragService.serchPureVector(body.query, body.topK);
  }

  /**
   * 向量库 + 大模型 查询
   */
  @Post('serch-pure-vector-ai')
  serchPureVectorAi(@Body() body: { query: string; topK?: number }) {
    return this.ragService.serchPureVectorAi(body.query, body.topK);
  }
}
