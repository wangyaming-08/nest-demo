/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { ChatOllama, OllamaEmbeddings } from '@langchain/ollama';
import { Inject, Injectable } from '@nestjs/common';
import { config } from 'src/config';
import { CHAT_OLLAMA } from 'src/ollama/ollama.constants';
import { MemoryVectorStore } from '@langchain/classic/vectorstores/memory';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { Document } from '@langchain/core/documents';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { StringOutputParser } from '@langchain/core/output_parsers';

@Injectable()
export class RagService {
  constructor(@Inject(CHAT_OLLAMA) private readonly llm: ChatOllama) {}

  // 向量化模型：把文本转成数字向量（用于相似度比较）：mxbai-embed-large:latest
  private embeddings = new OllamaEmbeddings({
    model: config.ollama.embedModel,
    baseUrl: config.ollama.baseUrl,
  });

  // 内存向量库 变量(null 表示未初始化)
  private vectorStore: MemoryVectorStore | null = null;
  private docCount = 0;

  // ── 加载文档到向量库 ───────────────────────────────────
  async loadDocuments(
    documents: { id: string; content: string; source?: string }[],
  ) {
    // 第一步 文本分块器对传入的文本进行分块
    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize: 500,
      chunkOverlap: 50,
      separators: ['\n\n', '\n', '。', '！', '？', ' ', ''],
    });

    // 文档块容器
    const allChunks: Document[] = [];

    for (const doc of documents) {
      const chunks = await splitter.createDocuments(
        [doc.content],
        [{ source: doc.source || doc.id, docId: doc.id }],
      );
      allChunks.push(...chunks);
    }

    // fromDocuments：批量向量化所有文档块，存入内存向量库
    // 内部调用 this.embeddings.embedDocuments(texts) 转成向量
    this.vectorStore = await MemoryVectorStore.fromDocuments(
      allChunks,
      this.embeddings,
    );
    this.docCount = documents.length;
    return {
      success: true,
      originalDocs: documents.length,
      totalChunks: allChunks.length,
      message: `加载 ${documents.length} 篇文档，共 ${allChunks.length} 个块`,
    };
  }
  /**
   * 纯向量查询
   */
  async serchPureVector(query: string, topK = 3) {
    if (!this.vectorStore) {
      return { error: '请先补充知识库' };
    }
    // 将问题query 向量化
    // 与向量库的数据进行相似度比较
    const result = await this.vectorStore.similaritySearchWithScore(
      query,
      topK,
    );
    return {
      query,
      result: result.map(([doc, score]) => ({
        content: doc.pageContent,
        source: doc.metadata.source || '',
        score,
      })),
    };
  }

  /**
   * 向量库 + 大模型进行查询
   */

  async serchPureVectorAi(question: string, topK = 3) {
    if (!this.vectorStore) {
      return { error: '请先补充知识库' };
    }
    console.log(
      '🚀 ~ RagService ~ serchPureVectorAi ~ this.vectorStore:',
      this.vectorStore,
    );
    // setp 1: 查询向量库
    const retrieved = await this.vectorStore.similaritySearchWithScore(
      question,
      topK,
    );
    console.log('🚀 ~ RagService ~ serchPureVectorAi ~ retrieved:', retrieved);

    // setp 2: 拼接向量结果
    const context = retrieved
      .map(([doc], i) => `[${i + 1}] ${doc.pageContent}`)
      .join('\n\n');
    console.log('🚀 ~ RagService ~ serchPureVectorAi ~ context:', context);

    // setp 3: 设置提示词
    const pormpt = ChatPromptTemplate.fromMessages([
      [
        'system',
        `你是知识库问答助手，严格基于参考资料回答。
        规则：
        1. 只根据参考资料内容回答，不能使用资料外的知识
        2. 资料中没有相关信息，回答"知识库中暂无相关内容"
        3. 回答简洁准确，使用中文

        参考资料：
        {context}`,
      ],
      ['human', '{question}'],
    ]);
    // setp 4: 使用大模型
    const chain = pormpt.pipe(this.llm).pipe(new StringOutputParser());
    const answer = await chain.invoke({ question, context });
    console.log('🚀 ~ RagService ~ serchPureVectorAi ~ answer:', answer);
    return {
      question,
      answer,
      sources: retrieved.map(([doc, score]) => ({
        content: doc.pageContent,
        source: doc.metadata.source,
        score: parseFloat(score.toFixed(4)),
      })),
    };
  }
}
