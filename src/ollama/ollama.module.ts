import { Global, Module } from '@nestjs/common';
import { ChatOllama } from '@langchain/ollama';
import { config } from '../config';
import { CHAT_OLLAMA } from './ollama.constants';

@Global()
@Module({
  providers: [
    {
      provide: CHAT_OLLAMA,
      useFactory: () =>
        new ChatOllama({
          model: config.ollama.chatModel,
          baseUrl: config.ollama.baseUrl,
          temperature: config.ollama.temperature,
          think: false,
          numPredict: 1024,
        }),
    },
  ],
  exports: [CHAT_OLLAMA],
})
export class OllamaModule {}
