// src/mcp-agent/mcp-agent.controller.ts

import { Controller, Post, Get, Body } from '@nestjs/common';
import { McpAgentService } from './mcp-agent.service';

@Controller('mcp-agent')
export class McpAgentController {
  constructor(private readonly mcpAgentService: McpAgentService) {}

  // GET /mcp-agent/tools → 查看已加载的 MCP 工具
  @Get('tools')
  listTools() {
    return this.mcpAgentService.listMcpTools();
  }

  // POST /mcp-agent/run → LangChain Agent 自主调用 MCP 工具
  @Post('run')
  runAgent(@Body() body: { message: string }) {
    return this.mcpAgentService.runAgent(body.message);
  }

  /**
   * 场景：电商客服助手，可以查用户信息、查天气（决定是否送货）、读取产品说明文件 展示 MCP Server 工具在真实业务场景里的串联使用
   */
  @Post('shopping')
  shoppingAssistant(@Body() body: { message: string }) {
    return this.mcpAgentService.runShoppingAssistant(body.message);
  }
}
