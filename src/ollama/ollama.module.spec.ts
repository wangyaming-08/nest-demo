import { Test, TestingModule } from '@nestjs/testing';
import { ChatOllama } from '@langchain/ollama';
import { OllamaModule } from './ollama.module';
import { CHAT_OLLAMA } from './ollama.constants';
import { ModelsModule } from '../models/models.module';
import { ModelsService } from '../models/models.service';
import { PromptsModule } from '../prompts/prompts.module';
import { PromptsService } from '../prompts/prompts.service';

describe('OllamaModule', () => {
  let module: TestingModule;

  beforeEach(async () => {
    module = await Test.createTestingModule({
      imports: [OllamaModule, ModelsModule, PromptsModule],
    }).compile();
  });

  it('should provide one shared ChatOllama instance', () => {
    const llm = module.get<ChatOllama>(CHAT_OLLAMA);
    const modelsService = module.get<ModelsService>(
      ModelsService,
    ) as ModelsService & {
      llm: ChatOllama;
    };
    const promptsService = module.get<PromptsService>(
      PromptsService,
    ) as PromptsService & {
      llm: ChatOllama;
    };

    expect(llm).toBeInstanceOf(ChatOllama);
    expect(modelsService.llm).toBe(llm);
    expect(promptsService.llm).toBe(llm);
  });
});
