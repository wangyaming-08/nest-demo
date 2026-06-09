/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/**
 * （PGVector 版本）
 */
import { ChatOllama, OllamaEmbeddings } from '@langchain/ollama';
import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import { config } from 'src/config';
import { CHAT_OLLAMA } from 'src/ollama/ollama.constants';
import {
  PGVectorStore,
  DistanceStrategy,
} from '@langchain/community/vectorstores/pgvector';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { Document } from '@langchain/core/documents';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { StringOutputParser } from '@langchain/core/output_parsers';
import { Pool } from 'pg';

@Injectable()
export class RagService implements OnModuleDestroy {
  constructor(@Inject(CHAT_OLLAMA) private readonly llm: ChatOllama) {}

  // 向量化模型：把文本转成数字向量（用于相似度比较）：mxbai-embed-large:latest
  private embeddings = new OllamaEmbeddings({
    model: config.ollama.embedModel,
    baseUrl: config.ollama.baseUrl,
  });

  // 创建 pg 连接池（Pool 负责管理数据库的连接）
  private pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  // 配置 PgVectorStore
  private pgVectorConfig = {
    pool: this.pool,
    collectionTableName: 'langchain_pg_collection', // 书架分区索引 通过索引可以查找分区
    collectionName: 'rag-knowledge-base', // 分区名（同一个书架（表）里的逻辑分区、不同业务的数据打不同的分区标签互不干扰）
    tableName: 'langchain_pg_embedding', // 真正存储向量数据的物理表
    columns: {
      idColumnName: 'id',
      vectorColumnName: 'embedding',
      contentColumnName: 'document',
      metadataColumnName: 'cmetadata',
    },
    distanceStrategy: 'cosine' as DistanceStrategy, //检索算法配置
  };

  private docCount = 0;

  // ── 加载文档到向量库 ───────────────────────────────────
  async loadDocuments(
    documents: { id: string; content: string; source?: string }[],
  ) {
    // 创建数据库
    // await PGVectorStore.initialize(this.embeddings, this.pgVectorConfig);
    // 第一步 设置文档分割规则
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
    // fromDocuments 内部会从 this.pool 取连接，用完自动归还
    // 不需要手动 end()
    await PGVectorStore.fromDocuments(
      allChunks,
      this.embeddings,
      this.pgVectorConfig,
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
    // initialize() 从 this.pool 借一个连接，查完自动归还
    // ✅ 不需要也不应该调用 end()
    const vectorStore = await PGVectorStore.initialize(
      this.embeddings,
      this.pgVectorConfig,
    );
    const result = await vectorStore.similaritySearchWithScore(query, topK);
    return {
      query,
      result: result.map(([doc, score]) => ({
        content: doc.pageContent,
        source: doc.metadata.source,
        similarity: parseFloat((1 - score).toFixed(4)), // 相似度
        rawDistance: parseFloat(score.toFixed(4)), // 距离
      })),
    };
  }

  /**
   * 向量库 + 大模型进行查询
   */

  async serchPureVectorAi(query: string, topK = 3) {
    // 第一步： 连接向量数据库、并查询向量
    const vectorStore = await PGVectorStore.initialize(
      this.embeddings,
      this.pgVectorConfig,
    );
    const retrieved = await vectorStore.similaritySearchWithScore(query, topK);

    // 第二步：拼接结果
    const filterList = retrieved.filter(([, score]) => score <= 0.5);
    if (filterList.length == 0) {
      return { query, answer: '知识库中没有找到相关内容', source: [] };
    }

    const context = retrieved
      .map(([doc, i]) => `[${i + 1}] ${doc.pageContent}`)
      .join('\n\n');

    // 第三步生成propmt
    const propmt = ChatPromptTemplate.fromMessages([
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
      ['human', '{query}'],
    ]);

    // 第四步：调用大模型进行查询
    const chain = propmt.pipe(this.llm).pipe(new StringOutputParser());
    const answer = await chain.invoke({ query, context });
    return {
      query,
      answer,
      sources: retrieved.map(([doc, score]) => ({
        content: doc.pageContent,
        source: doc.metadata.source,
        similarity: parseFloat((1 - score).toFixed(4)),
        rawDistance: parseFloat(score.toFixed(4)),
      })),
    };
  }
  delete() {
    this.pool.query('select * ');
  }

  async onModuleDestroy() {
    await this.pool.end();
    console.log('数据连接已关闭');
  }
}
