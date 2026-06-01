import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { WhatsappService } from './whatsapp.service';

@Controller('webhook/whatsapp')
export class WhatsappController {
  constructor(private readonly whatsappService: WhatsappService) {}

  @Get()
  verifyWebhook(@Query() query: Record<string, string | string[] | undefined>) {
    return this.whatsappService.verifyWebhook(query);
  }

  @Post()
  async receiveWebhook(@Body() payload: unknown) {
    return this.whatsappService.handleIncomingWebhook(payload);
  }
}
