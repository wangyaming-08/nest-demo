/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-call */
import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import { ChatOpenAI } from '@langchain/openai';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { config } from 'src/config';

const PipelineState = Annotation.Root({
  topic: Annotation<string>(),
  research: Annotation<string>(),
  outline: Annotation<string>(),
  draft: Annotation<string>(),
  finalArticle: Annotation<string>(),
  progress: Annotation<string[]>({
    reducer: (prev, curr) => [...prev, ...curr],
    default: () => [],
  }),
});

@Injectable()
export class PipelineService implements OnModuleInit {
  private graph: any;
  onModuleInit() {
    const llm = new ChatOpenAI({
      model: config.langGraph.model,
      apiKey: config.langGraph.apiKey,
      configuration: { baseURL: config.langGraph.baseURL },
      temperature: 0, // 工具调用用 0 温度，输出更确定
    });

    const researchAgent = async (state: typeof PipelineState.State) => {
      const response = await llm.invoke([
        new SystemMessage(
          `你是研究员。请严格遵守以下规则：
            1. 背景介绍控制在 2-3 句。
            2. 核心要点提供 3-5 个。
            3. 典型案例提供 1-2 个。
            4. 每条内容不超过 50 字。`,
        ),
        new HumanMessage(`请为主题"${state.topic}"收集素材。`),
      ]);
      return { research: response.content, progress: ['✅ 素材收集完成'] };
    };
    const outlineAgent = async (state: typeof PipelineState.State) => {
      const response = await llm.invoke([
        new SystemMessage(
          `你是一位资深的内容策划专家。你的任务是根据提供的素材，为文章生成结构清晰的大纲。
            请严格遵守以下格式要求：
            - 使用 '# 章节' 表示主标题
            - 使用 '- 子项' 表示具体内容
            - 大纲必须包含 3 到 5 个章节
            - 不要输出任何多余的寒暄或解释，直接输出大纲内容。`,
        ),
        new HumanMessage(
          `请根据以下素材，为「${state.topic}」生成大纲：\n\n${state.research}`,
        ),
      ]);
      return {
        outline: response.content as string,
        progress: ['✅ 大纲生成完成'],
      };
    };

    const writingAgent = async (state: typeof PipelineState.State) => {
      const response = await llm.invoke([
        new SystemMessage(
          `你是一位资深的专业撰稿人。你的任务是根据提供的大纲和素材，撰写一篇高质量的文章。
            请严格遵守以下要求：
            1. 字数必须严格控制在 400 到 600 字之间。
            2. 行文流畅，逻辑连贯，不要生硬地堆砌素材。
            3. 严格按照大纲的结构进行展开。
            4. 直接输出文章正文，不要包含“好的”、“以下是文章”等任何多余的开场白或解释。`,
        ),
        new HumanMessage(
          `请根据以下信息撰写文章：
            【主题】：${state.topic}
            【大纲】：${state.outline}
            【参考素材】：${state.research}`,
        ),
      ]);
      return {
        draft: response.content,
        progress: ['✅ 初稿写作完成'],
      };
    };

    const reviewAgent = async (state: typeof PipelineState.State) => {
      const res = await llm.invoke([
        new SystemMessage(
          `你是一位资深的专业编辑。你的任务是审校并优化提供的文章草稿。
            请严格遵守以下要求：
            1. 修正文章中的错别字、语病和标点符号错误。
            2. 润色语言，使行文更加流畅、专业，逻辑更加严密。
            3. 保持文章的原意和核心结构不变，不要随意删减重要信息。
            4. 直接输出优化后的全文，不要包含“好的”、“以下是优化后的文章”等任何多余的开场白或解释。`,
        ),
        new HumanMessage(`请审校并优化以下文章草稿：\n\n${state.draft}`),
      ]);
      return {
        finalArticle: res.content as string,
        progress: ['✅ 审校优化完成'],
      };
    };

    this.graph = new StateGraph(PipelineState)
      .addNode('researchNode', researchAgent)
      .addNode('outlineNode', outlineAgent)
      .addNode('writing', writingAgent)
      .addNode('review', reviewAgent)
      .addEdge(START, 'researchNode')
      .addEdge('researchNode', 'outlineNode')
      .addEdge('outlineNode', 'writing')
      .addEdge('writing', 'review')
      .addEdge('review', END)
      .compile();
  }
  async createContent(topic: string) {
    const t0 = Date.now();
    const result = await this.graph.invoke({ topic });
    return {
      topic,
      progress: result.progress,
      finalArticle: result.finalArticle,
      totalTime: `${Date.now() - t0}ms`,
    };
  }
}
