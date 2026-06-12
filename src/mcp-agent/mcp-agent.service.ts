/* eslint-disable @typescript-eslint/restrict-template-expressions */
/* eslint-disable @typescript-eslint/no-base-to-string */
/* eslint-disable @typescript-eslint/no-unsafe-argument */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-call */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ChatOllama } from '@langchain/ollama';
import { config } from '../config';
import { MultiServerMCPClient } from '@langchain/mcp-adapters';
import {
  AIMessage,
  HumanMessage,
  SystemMessage,
  ToolMessage,
} from '@langchain/core/messages';

@Injectable()
export class McpAgentService implements OnModuleInit, OnModuleDestroy {
  // 初始化一个基于 Ollama 的本地大语言模型（LLM）实例
  private llm = new ChatOllama({
    model: config.ollama.chatModel,
    baseUrl: config.ollama.baseUrl,
    temperature: 0.1,
    think: false,
    numPredict: 1024,
  });
  // MultiServerMCPClient：同时连接多个 MCP Server
  private mcpClient: MultiServerMCPClient;

  // 从 MCP 转换来的 LangChain Tools
  private mcpTools: any[] = [];

  // ── 模块启动时初始化 MCP 连接 ─────────────────────
  async onModuleInit() {
    /**
     * 实例化一个“多服务器 MCP 客户端
     */
    this.mcpClient = new MultiServerMCPClient({
      // 连接配置：可以同时连接多个 MCP Server
      mcpServers: {
        // 自定义的本地 MCP Server（stdio 模式）
        'local-tools': {
          transport: 'stdio',
          command: 'tsx',
          args: ['src/mcp-server/server.ts'],
          env: { ...process.env } as Record<string, string>,
        },
        // 'community-filesystem': {
        //   transport: 'stdio',
        //   command: 'npx',
        //   // 注意：最后一个参数是你允许 AI 访问的本地文件夹路径
        //   args: [
        //     '-y',
        //     '@modelcontextprotocol/server-filesystem',
        //     '/Users/wym/Downloads/workspace/AI项目/my-nest-demo/',
        //   ],
        // },
      },
    });

    // 把所有 MCP Server 的工具转成 LangChain Tools 格式
    // 之后就可以像普通 LangChain Tool 一样使用
    this.mcpTools = await this.mcpClient.getTools();
    console.log(`✅ MCP Agent 已加载 ${this.mcpTools.length} 个工具：`);

    this.mcpTools.forEach((t) =>
      console.log(`   - ${t.name}: ${t.description?.slice(0, 50)}`),
    );
  }
  // ── 只获取工具列表（不执行）──────────────────────
  listMcpTools() {
    return this.mcpTools.map((t) => ({
      name: t.name,
      description: t.description,
    }));
  }
  // ── Agent 执行（LLM 自主决策调用 MCP 工具）─────────
  async runAgent(userMessage: string) {
    if (!this.mcpTools.length) {
      return { error: 'MCP 工具未初始化，请稍后重试' };
    }
    // 第一步：把 MCP Tools 绑定到 LLM（和普通 LangChain Tools 完全一样）
    const llmWithTools = this.llm.bindTools(this.mcpTools);

    // 第二部： 工具MCP 通过name 找到对应 Tool 执行
    const toolMap = Object.fromEntries(
      this.mcpTools.map((item) => [item.name, item]),
    );
    // 第三步大模型决定使用哪些工具
    const messages: any[] = [
      new SystemMessage(
        `你是一个智能助手，可以使用以下工具帮助用户：
          - query_users：查询用户数据库
          - read_file：读取项目文件
          - write_file：写入文件
          - get_weather：查询城市天气
          根据用户的问题，选择合适的工具获取信息后回答。用中文回答。`,
      ),
      new HumanMessage(userMessage),
    ];
    const steps: string[] = [];
    let roundCount = 0;

    while (roundCount <= 6) {
      roundCount++;
      const response: any = await llmWithTools.invoke(messages);
      messages.push(response);
      if (!response.tool_calls || response.tool_calls.length == 0) {
        steps.push(`💬 [最终回答] ${response.content}`);
        break;
      }

      // 执行 MCP 工具调用
      for (const toolCall of response.tool_calls) {
        steps.push(
          `🔧 [调用MCP工具] ${toolCall.name}(${JSON.stringify(toolCall.args)})`,
        );
        console.error(
          `🔧 [调用MCP工具] ${toolCall.name}(${JSON.stringify(toolCall.args)})`,
        );
        const toolFn = toolMap[toolCall.name];
        if (!toolFn) {
          const errMsg = `工具不存在：${toolCall.name}`;
          steps.push(`❌ [错误] ${errMsg}`);
          messages.push(
            new ToolMessage({
              content: errMsg,
              tool_call_id: toolCall.id ?? '',
            }),
          );
          continue;
        }
        // 调用 MCP 工具（底层通过 MCP 协议发请求给 Server）
        const result = await toolFn.invoke(toolCall.args);
        steps.push(`✅ [工具结果] ${String(result).slice(0, 200)}`);

        messages.push(
          new ToolMessage({
            content: String(result),
            tool_call_id: toolCall.id ?? '',
          }),
        );
      }
    }
    const lastAI = [...messages].reverse().find((m) => m instanceof AIMessage);
    console.log('🚀 ~ McpAgentService ~ runAgent ~ messages:', messages);
    return {
      userMessage,
      steps,
      totalRounds: roundCount,
      answer: lastAI?.content ?? '抱歉，无法完成请求',
    };
  }
  /**
   * 电商客服助手，可以查用户信息、查天气（决定是否送货）、读取产品说明文件 展示 MCP Server 工具在真实业务场景里的串联使用
   */
  // ── 综合业务场景：电商配送助手 ────────────────────────
  async runShoppingAssistant(userMessage: string) {
    // 第一步 将MCP工具和大模型绑定
    const llmWithTools = this.llm.bindTools(this.mcpTools);
    // 第二步：为大模型定位角色、存储对话消息
    const messages: any[] = [
      new SystemMessage(
        `你是「极速购」电商平台的智能配送助手。
          你可以使用以下工具帮助用户：
          - query_users：查询用户信息和收货地址
          - get_weather：查询配送地区天气，判断是否适合配送
          - read_file：读取产品说明书或配送政策文件

          工作原则：
          1. 先确认用户信息，再查配送地区天气
          2. 雨天/恶劣天气提醒用户可能延迟
          3. 基于实际情况给出配送预估
          4. 回答简洁友好，使用中文`,
      ),
      new HumanMessage(userMessage),
    ];

    const steps: string[] = [];
    let roundCount = 0;
    const toolMap = Object.fromEntries(
      this.mcpTools.map((item) => [item.name, item]),
    );
    while (roundCount <= 6) {
      roundCount++;
      const response = await llmWithTools.invoke(messages);
      messages.push(response);

      if (!response.tool_calls || response.tool_calls.length == 0) {
        steps.push(`💬 [最终回答] ${response.content}`);
        break;
      }
      for (const toolCall of response.tool_calls) {
        console.error(
          '🚀 ~ McpAgentService ~ runShoppingAssistant ~ toolCall:',
          toolCall,
        );
        steps.push(
          `🔧 [调用MCP工具] ${toolCall.name}(${JSON.stringify(toolCall.args)})`,
        );
        const toolFun = toolMap[toolCall.name];
        if (!toolFun) {
          const errMsg = `工具不存在：${toolCall.name}`;
          steps.push(`❌ [错误] ${errMsg}`);
          messages.push(
            new ToolMessage({
              content: errMsg,
              tool_call_id: toolCall.id ?? '',
            }),
          );
          continue;
        }
        const result = await toolFun.invoke(toolCall.args);
        steps.push(`✅ [工具结果] ${String(result).slice(0, 200)}`);
        messages.push(
          new ToolMessage({
            content: String(result),
            tool_call_id: toolCall.id ?? '',
          }),
        );
      }
    }
    const lastAI = [...messages].reverse().find((m) => m instanceof AIMessage);
    console.log('🚀 ~ McpAgentService ~ runAgent ~ messages:', messages);
    return {
      userMessage,
      steps,
      totalRounds: roundCount,
      answer: lastAI?.content ?? '抱歉，无法完成请求',
    };
  }

  async onModuleDestroy() {
    await this.mcpClient.close();
  }
}
