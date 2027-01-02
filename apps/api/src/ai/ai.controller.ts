import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { aiItemRequestSchema, aiPhotoRequestSchema, type AiItemResponse, type AiPhotoResponse } from '@thrumwell/shared';
import { createZodDto } from '../common/zod-dto.js';
import { GenuineAppOnly } from '../integrity/play-integrity.guard.js';
import { GeminiService } from './gemini.service.js';

class AiPhotoRequestDto extends createZodDto(aiPhotoRequestSchema) {}
class AiItemRequestDto extends createZodDto(aiItemRequestSchema) {}

/** Per-client (IP) limits. Photo calls are the expensive ones. */
export const PHOTO_LIMITS = { minute: { limit: 6, ttl: 60_000 }, hour: { limit: 60, ttl: 3_600_000 } };
export const ITEM_LIMITS = { minute: { limit: 20, ttl: 60_000 }, hour: { limit: 300, ttl: 3_600_000 } };

@Controller('ai')
export class AiController {
  constructor(private readonly gemini: GeminiService) {}

  /** Lets the app's "Test connection" check its access token without spending a Gemini call. */
  @Get('check')
  check(): { ok: true } {
    return { ok: true };
  }

  /** Identify foods in a meal photo. Nothing is stored: the image lives only for this request. */
  @Post('photo')
  @HttpCode(200)
  @Throttle(PHOTO_LIMITS)
  @GenuineAppOnly()
  async photo(@Body() body: AiPhotoRequestDto): Promise<AiPhotoResponse> {
    const analysis = await this.gemini.analyzePhoto(body.imageBase64, body.mimeType, body.hint);
    return { analysis, model: this.gemini.model };
  }

  /** Estimate nutrition for one named food at a portion, for items not in the local database. */
  @Post('item')
  @HttpCode(200)
  @Throttle(ITEM_LIMITS)
  @GenuineAppOnly()
  async item(@Body() body: AiItemRequestDto): Promise<AiItemResponse> {
    const estimate = await this.gemini.estimateItem(body.name, body.grams);
    return { estimate, model: this.gemini.model };
  }
}
