import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { McpClientModule } from './mcp-client/mcp-client.module';
import { McpAgentModule } from './mcp-agent/mcp-agent.module';

@Module({
  imports: [PrismaModule, McpClientModule, McpAgentModule], // 注册子模块
})
export class AppModule {}
