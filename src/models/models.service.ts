import { Inject, Injectable } from '@nestjs/common';
import { ChatOllama } from '@langchain/ollama';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import type { Response } from 'express';
import { StringOutputParser } from '@langchain/core/output_parsers';
import { CHAT_OLLAMA } from '../ollama/ollama.constants';

@Injectable()
export class ModelsService {
  constructor(
    @Inject(CHAT_OLLAMA) private readonly llm: ChatOllama,
  ) {}

  /**
   * 接受用户输入的消息，调用 Ollama 模型进行对话，并返回模型的回答和使用情况
   * invoke 一次行返回回答结果
   */
  async sendMessage(message: string) {
    const response = await this.llm.invoke([new HumanMessage(message)]);
    return {
      question: message,
      answer: response.content,
      usage: response.usage_metadata,
    };
  }
  /**
   * 设定系统角色
   */
  async systemChat(system: string, message: string) {
    const response = await this.llm.invoke([
      new SystemMessage(system),
      new HumanMessage(message),
    ]);
    return {
      question: message,
      answer: response.content,
      usage: response.usage_metadata,
    };
  }
  /**
   * 流式输出内容
   */
  async chatStream(message: string, res: Response) {
    // 设置响应头，告诉客户端这是一个流式响应
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');

    const chain = this.llm.pipe(new StringOutputParser());
    const stream = await chain.stream([new HumanMessage(message)]);

    // sse 格式固定： data： 服务器发送的数据\n\n
    for await (const chunk of stream) {
      res.write(`data: ${JSON.stringify(chunk)}\n\n`);
    }
    // 当流结束时，发送一个特殊的事件通知客户端
    res.write(`data: [DONE]\n\n`);
    res.end();
  }

  async chatWithParser(message: string) {
    // prompt → llm → parser 三步流水线
    // StringOutputParser 把 AIMessage.content 提取成纯字符串
    const chain = this.llm.pipe(new StringOutputParser());
    const answer = await chain.invoke([new HumanMessage(message)]);
    // answer 直接是字符串，不是 AIMessage 对象
    return { question: message, answer };
  }
}
