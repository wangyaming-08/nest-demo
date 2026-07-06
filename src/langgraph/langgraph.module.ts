import { Module } from '@nestjs/common';
import { LanggraphService } from './langgraph.service';
import { LanggraphController } from './langgraph.controller';
import { ArticleService } from './article.service';
import { ReactAgentService } from './react-agent.service';
import { RoutingService } from './routing.service';
import { ParallelService } from './parallel.service';
import { SupervisorService } from './supervisor.service';
import { PipelineService } from './pipeline.service';
import { CodeReviewService } from './code-review.service';
import { EmailApprovalService } from './email-approval.service';

@Module({
  providers: [
    LanggraphService,
    ArticleService,
    ReactAgentService,
    RoutingService,
    ParallelService,
    SupervisorService,
    PipelineService,
    CodeReviewService,
    EmailApprovalService,
  ],
  exports: [
    LanggraphService,
    ArticleService,
    ReactAgentService,
    RoutingService,
    ParallelService,
  ],
  controllers: [LanggraphController],
})
export class LanggraphModule {}
