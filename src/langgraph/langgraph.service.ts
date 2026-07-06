/* eslint-disable @typescript-eslint/no-unsafe-return */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-call */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ChatOpenAI } from '@langchain/openai';
import { config } from '../config';
import {
  END,
  MemorySaver,
  MessagesAnnotation,
  START,
  StateGraph,
} from '@langchain/langgraph';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';

/**
 * MessagesAnnotation
 * 它的作用是为你的 AI 智能体提供一个内置的“记忆本”（共享状态），让你无需手动编写复杂的代码，就能轻松管理多轮对话的历史消息
 */
@Injectable()
export class LanggraphService implements OnModuleInit {
  private simpleGraph: any;
  private memoryGraph: any;

  // 专为云端大模型设计。它通常用于连接 OpenAI 官方 API
  //   private llm = new ChatOpenAI({
  //     model: config.langGraph.model,
  //     apiKey: config.langGraph.apiKey,
  //     configuration: { baseURL: config.langGraph.baseURL },
  //     temperature: config.langGraph.temperature,
  //   });
  private llm = new ChatOpenAI({
    model: config.langGraphLocal.model,
    apiKey: config.langGraphLocal.apiKey,
    configuration: { baseURL: config.langGraphLocal.baseURL },
    temperature: config.langGraphLocal.temperature,
  });

  onModuleInit() {
    // ── 工作流一：无记忆，每次 invoke 独立 ─────────────
    const callModel = async (state: typeof MessagesAnnotation.State) => {
      // state.messages 包含本次传入的所有消息
      const response = await this.llm.invoke(state.messages);
      // 只返回新增的消息，LangGraph 自动追加（不覆盖历史）
      return { messages: [response] };
    };

    /**
     *  AI 工作流图
     * new StateGraph： 初始化一个状态图实例
     * MessagesAnnotation：是传入的状态模式，提供一个支持自动追踪的【messages】数据，作为整个图执行过程中的全局共享状态
     * START 是 LangGraph 提供的虚拟入口节点
     * END 是 LangGraph 提供的虚拟终止节点。
     */
    this.simpleGraph = new StateGraph(MessagesAnnotation)
      .addNode('callModel', callModel) // 向图中注入一个工作节：节点唯一标识，时机执行逻辑函数
      .addEdge(START, 'callModel') // 定义一条固定方向的边（流转规则）这条边表示：当图被触发执行时，第一个执行的任务是 callModel 节点。
      .addEdge('callModel', END) // 定义另一条固定方向的边
      .compile(); // 将上述定义好的图结构编译为可执行的运行时对象。
    console.log(`✅ LangGraph 初始化完成，模型：${config.langGraph.model}`);

    // ── 工作流二：有记忆，同 threadId 共享历史 ──────────
    const callModelWithMemory = async (
      state: typeof MessagesAnnotation.State,
    ) => {
      const messages = [
        new SystemMessage('你是专业的 AI 助手，请记住对话上下文。'),
        ...state.messages, // 展开全部历史，让 LLM 看到完整上下文
      ];
      const response = await this.llm.invoke(messages);
      return { messages: [response] };
    };

    this.memoryGraph = new StateGraph(MessagesAnnotation)
      .addNode('callModel', callModelWithMemory)
      .addEdge(START, 'callModel')
      .addEdge('callModel', END)
      .compile({ checkpointer: new MemorySaver() }); // 传入 checkpointer 开启记忆
  }

  // 单个节点 无记忆
  async simpleChat(message: string): Promise<string> {
    const result = await this.simpleGraph.invoke({
      messages: [
        new SystemMessage('你是专业的 AI 助手，回答简洁清晰。'),
        new HumanMessage(message),
      ],
    });
    return (result.messages.at(-1).content as string) || '无返回内容';
  }

  // 有记忆，同 threadId 共享历史信息
  async memoryChat(threadId: string, message: string): Promise<string> {
    const result = await this.memoryGraph.invoke(
      { messages: [new HumanMessage(message)] },
      { configurable: { thread_id: threadId } }, // thread_id 区分不同会话
    );
    return result.messages.at(-1).content as string;
  }

  // 获取历史会话记录
  async getHistory(threadId: string) {
    const state = await this.memoryGraph.getState({
      configurable: { thread_id: threadId },
    });
    return (state.values.messages ?? []).map((m: any, i: number) => ({
      index: i,
      role: m._getType?.() === 'human' ? 'user' : 'assistant',
      content: m.content,
    }));
  }
}
