import { Module } from '@nestjs/common';
import { AiController } from './ai.controller.js';
import { GeminiService } from './gemini.service.js';

@Module({
  controllers: [AiController],
  providers: [GeminiService],
})
export class AiModule {}
