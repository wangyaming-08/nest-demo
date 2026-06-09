import { Test, TestingModule } from '@nestjs/testing';
import { ModelsService } from './models.service';
import { OllamaModule } from '../ollama/ollama.module';

describe('ModelsService', () => {
  let service: ModelsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [OllamaModule],
      providers: [ModelsService],
    }).compile();

    service = module.get<ModelsService>(ModelsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
