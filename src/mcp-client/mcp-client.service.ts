/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

@Injectable()
export class McpClientService implements OnModuleInit, OnModuleDestroy {
  private client: Client;
  private transport: StdioClientTransport;

  // ── 模块启动时连接 MCP Server ──────────────────────
  async onModuleInit() {
    /**
     * 实例化一个MCP 客户端对象
     * 识别来源：Server 知道是谁在调用它。
     * 能力协商：在建立连接的握手阶段，双方会确认彼此的协议版本是否兼容。
     * capabilities: 声明客户端能力
     */
    this.client = new Client(
      {
        name: 'nestjs-demo-mcp-server',
        version: '1.0.0',
      },
      { capabilities: {} },
    );

    // stdio 模式：NestJS 以子进程方式启动 MCP Server
    /**
     * 配置并创建一个“标准输入输出（Stdio）传输层
     * 告诉 NestJS 客户端，当需要连接时，去执行什么命令。
     * 它会在后台拉起一个全新的子进程，相当于在终端里执行了 tsx src/mcp-server/server.ts。
     */
    this.transport = new StdioClientTransport({
      command: 'tsx', // 启动命令
      args: ['src/mcp-server/server.ts'], // 参数
      env: Object.fromEntries(
        Object.entries(process.env).filter(([, value]) => value !== undefined),
      ) as Record<string, string>, //传递环境变量
    });

    await this.client.connect(this.transport);
    console.log('✅ MCP Client 已连接到 MCP Server');
  }

  // ── 获取所有可用工具列表 ──────────────────────────
  async listTools() {
    const response = await this.client.listTools();
    return response.tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    }));
  }

  // ── 调用指定工具 ──────────────────────────────────
  async callTool(toolName: string, args: Record<string, any>) {
    const response = await this.client.callTool({
      name: toolName,
      arguments: args,
    });
    // MCP 响应里 content 是数组，取第一个 text 内容
    const textContent = (response.content as any[]).find(
      (c) => c.type == 'text',
    );
    return {
      tool: toolName,
      result: textContent?.text ?? '工具无返回内容',
      isError: response.isError ?? false,
    };
  }

  // ── 模块关闭时关闭 MCP Server ──────────────────────
  async onModuleDestroy() {
    await this.client.close();
    console.log('MCP Client 已断开连接');
  }
}
