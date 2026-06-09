import { Inject, Injectable } from '@nestjs/common';
import { ChatOllama } from '@langchain/ollama';
import {
  ChatPromptTemplate,
  FewShotPromptTemplate,
  PromptTemplate,
} from '@langchain/core/prompts';
import { StringOutputParser } from '@langchain/core/output_parsers';
import { CHAT_OLLAMA } from '../ollama/ollama.constants';

@Injectable()
export class PromptsService {
  constructor(@Inject(CHAT_OLLAMA) private readonly llm: ChatOllama) {}

  async translate(text: string, targetLanguage: string) {
    const prompt = ChatPromptTemplate.fromMessages([
      ['system', '你是一个翻译助手，帮助用户将文本翻译成指定语言'],
      ['user', '请使用{targetLanguage}翻译: {text}'],
    ]);

    const chain = prompt.pipe(this.llm).pipe(new StringOutputParser());

    const result = await chain.invoke({ text, targetLanguage });
    return { original: text, translation: result };
  }
  /**
   * 输出总结
   */
  async summary(text: string, maxNum: number) {
    const prompt = ChatPromptTemplate.fromTemplate(
      '请把一下内容总结成不超过{maxNum}个字的标题：{text}',
    );
    const chain = prompt.pipe(this.llm).pipe(new StringOutputParser());

    const title = await chain.invoke({ text, maxNum });
    return { text, title };
  }
  /**
   * 少样本学习
   */
  async classif(user_input: string) {
    const examples = [
      {
        user_input: '我上周买的那件衬衫，洗了一次就掉色，能不能退？',
        intent: '退货',
      },
      { user_input: '这个商品和描述不符，我要申请退货', intent: '退货' },
      { user_input: '收到货发现包装破损，能换个新的吗？', intent: '换货' },
      { user_input: '这个耳机一边没声音，可以换货吗', intent: '换货' },
      { user_input: '这款手机支持无线充电吗？', intent: '咨询' },
      { user_input: '这个面霜敏感肌能用吗？会不会过敏？', intent: '咨询' },
      { user_input: '请问发货地是哪里？大概几天能到？', intent: '咨询' },
      { user_input: '客服态度太差了，我要投诉！', intent: '投诉' },
      { user_input: '物流一个星期了还没到，怎么回事？', intent: '投诉' },
    ];

    const examplePrompt = PromptTemplate.fromTemplate(
      '用户：{user_input}\n意图分类：{intent}',
    );

    const fewShotPromp = new FewShotPromptTemplate({
      examples,
      examplePrompt,
      prefix: `你是一个电商客服意图识别专家。请根据用户的输入，将其严格分类为以下4类之一：【退货】、【换货】、【咨询】、【投诉】。

【核心判断规则】（请严格遵守）：
1. 【咨询】：只要用户是在**购买前**询问产品功效、适用肤质、物流、尺码等，**即使包含“过敏”、“破损”、“掉色”等负面词汇，也绝对属于【咨询】**。
2. 【退货】：用户明确表示**已经购买**，并要求退回商品或退款。
3. 【换货】：用户明确表示**已经购买**，并要求更换商品。
4. 【投诉】：用户明确表达愤怒、不满，或反馈已购买的商品出现严重质量问题、客服态度差等。

【输出要求】：只输出分类标签（如：咨询），不要输出任何解释或多余字符。`,
      inputVariables: ['user_input'],
    });

    const finalPrompt = await fewShotPromp.format({ user_input });
    const res = await this.llm.invoke(finalPrompt);

    return { user_input, label: res.content };
  }

  async codeReview(code: string, language: string) {
    const prompt = ChatPromptTemplate.fromMessages([
      ['system', '你是一个资深的 {language} 代码审查专家。'],
      ['human', '请审查以下代码：\n{code}'],
    ]);
    const chain = prompt.pipe(this.llm).pipe(new StringOutputParser());

    const review = await chain.invoke({ code, language });

    return { language, code, review };
  }
}
