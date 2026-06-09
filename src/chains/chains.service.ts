import { Injectable, Inject } from '@nestjs/common';
import { CHAT_OLLAMA } from '../ollama/ollama.constants';
import { ChatOllama } from '@langchain/ollama';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import {
  RunnableSequence,
  RunnablePassthrough,
  RunnableLambda,
} from '@langchain/core/runnables';
import { StringOutputParser } from '@langchain/core/output_parsers';

@Injectable()
export class ChainsService {
  constructor(@Inject(CHAT_OLLAMA) private readonly llm: ChatOllama) {}

  // ── 多步骤链：文章润色（分析问题 → 润色文章）──────────
  // RunnableSequence：把多个步骤组合成顺序链
  // RunnablePassthrough：透传输入值（保留原始输入不修改）
  /**
   * 1、传入文章内容 article
   * 2、定义prompt：用于分析文章问题，不修改文章
   * 3、定义prompt：接受上一步分析出的问题和文章 然后调用大模型进行修改
   * 4、使用RunnableSequence组装链路
   */
  async createPost(article: string) {
    // 1. 定义第一步的 Prompt：分析问题
    const analyzePrompt = ChatPromptTemplate.fromMessages([
      [
        'system',
        '你是一位资深的文字编辑。请仔细分析以下文章，指出其中的逻辑问题、语病、表达不流畅的地方，并给出具体的修改建议。只输出分析结果，不要重写文章。',
      ],
      ['human', '待分析的文章：\n{article}'],
    ]);

    // 2. 定义第二步的 Prompt：根据分析结果润色
    const polishPrompt = ChatPromptTemplate.fromMessages([
      [
        'system',
        '你是一位优秀的专栏作家。请根据编辑提供的【修改建议】，对【原文】进行深度润色。要求：保留原文核心思想，优化语言表达，使文章更具吸引力和逻辑性。',
      ],
      ['human', '【原文】：\n{article}\n\n【修改建议】：\n{analysis}'],
    ]);

    // 3. 使用 LCEL 组装多步骤链
    const polishChain = RunnableSequence.from([
      {
        // 第一步：将原文传给分析 Prompt
        analysis: analyzePrompt.pipe(this.llm).pipe(new StringOutputParser()),
        article: new RunnablePassthrough(),
      },
      polishPrompt.pipe(this.llm).pipe(new StringOutputParser()),
    ]);

    // 4. 调用方法
    const result = await polishChain.invoke({ article });
    return { original: article, polished: result };
  }

  async createBlog(keywords: string, style: string) {
    // 第一步 生成博客标题 (Generate Title)
    const titlePrompt = ChatPromptTemplate.fromMessages([
      [
        'system',
        `你是一位拥有 10 年经验的资深新媒体主编。你的任务是根据用户提供的【关键词】和【文章风格】，构思出极具吸引力、点击率高且符合该风格调性的博客标题。`,
      ],
      [
        'human',
        `请根据以下信息生成 5 个备选博客标题：
          - 核心关键词：{keywords}
          - 期望风格：{style}

          要求：
          1. 标题必须包含核心关键词或相关衍生词。
          2. 标题长度控制在 15-25 字之间。
          3. 严格契合指定的风格调性（如：幽默风趣、专业严谨、情感共鸣等）。
          4. 仅输出 5 个标题，不要包含任何解释性废话。`,
      ],
    ]);
    // 第二步 基于选定的标题，规划文章骨架。
    const outlinePrompt = ChatPromptTemplate.fromMessages([
      [
        'system',
        `你是一位逻辑严密的专栏策划。你的任务是根据选定的标题、关键词和风格，规划一篇结构清晰、逻辑连贯的博客大纲。`,
      ],
      [
        'human',
        ` 请为以下主题生成一份详细的博客大纲：
          - 选定标题：{title}
          - 核心关键词：{keywords}
          - 期望风格：{style}

          要求：
          1. 大纲需包含引言（Intro）、3-4 个核心章节（H2）以及结语（Conclusion）。
          2. 每个核心章节下，需列出 2-3 个子要点（H3 或核心论点）。
          3. 结构安排必须符合 {style} 的行文逻辑。
          4. 请以 Markdown 列表格式输出大纲。
        `,
      ],
    ]);

    // 第三步 撰写引言与正文 (Write Content)
    const contentPrompt = ChatPromptTemplate.fromMessages([
      [
        'system',
        '你是一位才华横溢的专栏作家。你的任务是根据大纲撰写博客的完整正文。你必须严格把控文字调性，确保内容既有深度又符合指定的风格。',
      ],
      [
        'human',
        `
        请根据以下大纲撰写博客正文：
          - 文章标题：{title}
          - 期望风格：{style}
          - 核心关键词：{keywords}
          - 文章大纲：
          {outline}
          要求：
          1. 必须包含引人入胜的引言和总结升华的结语。
          2. 正文内容需自然融入关键词，避免生硬堆砌。
          3. 语言风格必须高度契合 {style}。
          4. 适当使用 Markdown 格式（如加粗、引用、列表）提升阅读体验。
          5. 直接输出正文内容，不要重复标题。
        `,
      ],
    ]);
    // 第四步 审阅与优化 (Review & Refine)
    const reviewPrompt = ChatPromptTemplate.fromMessages([
      [
        'system',
        '你是一位极其严苛的文字编辑。你的任务是对初稿进行深度审阅和润色，确保文章完美契合指定的风格，且没有任何语病或逻辑断层。',
      ],
      [
        'human',
        `请审阅并润色以下博客草稿：
          - 期望风格：{style}
          - 核心关键词：{keywords}
          - 博客草稿：
          {draft}

          要求：
          1. 检查文章是否偏离了 {style} 的调性，如果有，请进行修正。
          2. 优化过渡句，使段落之间的衔接更加丝滑。
          3. 修正错别字、语病，精简冗余的表达。
          4. 确保关键词在文中的分布自然合理。
          5. 直接输出润色后的最终完美版本。`,
      ],
    ]);

    const chain = RunnableSequence.from([
      // 第一步：生成标题
      // 此时输入是 { keywords, style }
      // 输出追加了 title，变成 { keywords, style, title }
      RunnablePassthrough.assign({
        title: titlePrompt.pipe(this.llm).pipe(new StringOutputParser()),
      }),
      new RunnableLambda({
        func: (input: { title: string }) => {
          console.log('🚀 [调试] 生成的标题是:', input.title);
          return input; // 必须返回原数据，保证链不断裂
        },
      }),
      // 第二步：生成大纲
      // 此时输入是 { keywords, style, title }
      // 输出追加了 outline，变成 { keywords, style, title, outline }
      RunnablePassthrough.assign({
        outline: outlinePrompt.pipe(this.llm).pipe(new StringOutputParser()),
      }),
      // 第三步：撰写正文
      // 此时输入是 { keywords, style, title, outline }
      // 输出追加了 draft，变成 { keywords, style, title, outline, draft }
      RunnablePassthrough.assign({
        draft: contentPrompt.pipe(this.llm).pipe(new StringOutputParser()),
      }),
      // 第四步：审阅与优化
      // 此时输入包含 { draft, style, keywords }，完美匹配 reviewPrompt 的变量
      // 最终输出为纯字符串（润色后的文章）
      reviewPrompt.pipe(this.llm).pipe(new StringOutputParser()),
    ]);

    return await chain.invoke({ keywords, style });
  }

  /**
   * 条件链的使用
   */
  async chainRouter(question: string) {
    const COMPLAINT_CATEGORIES: Record<string, string> = {
      BILLING: '账单问题',
      TECH_ISSUE: '技术故障',
      SERVICE_ATTITUDE: '服务态度',
      PRODUCT_SUGGESTION: '产品建议',
      OTHER: '其他',
    };

    const typePrompt = ChatPromptTemplate.fromMessages([
      [
        'system',
        `你是一个客诉分类引擎。请分析用户的客诉内容，并返回对应的分类 Key 和摘要。
          可选的分类 Key 及其含义如下：
          - BILLING: 账单问题
          - TECH_ISSUE: 技术故障
          - SERVICE_ATTITUDE: 服务态度
          - PRODUCT_SUGGESTION: 产品建议
          - OTHER: 其他

          请严格按照上述 Key 输出，不要自行编造。`,
      ],
      ['human', '{question}'],
    ])
      .pipe(this.llm)
      .pipe(new StringOutputParser());

    const key = await typePrompt.invoke({ question });

    const systemType =
      COMPLAINT_CATEGORIES[key] || COMPLAINT_CATEGORIES['OTHER'];

    const chainPrompt = ChatPromptTemplate.fromMessages([
      ['system', systemType],
      ['human', '{question}'],
    ])
      .pipe(this.llm)
      .pipe(new StringOutputParser());

    return await chainPrompt.invoke({ question });
  }
}
