import { Controller, Sse, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Observable } from 'rxjs';
import { CurrentUser } from '../decorators/current-user.decorator';
import { Roles } from '../decorators/roles.decorator';
import { AuthGuard } from '../guards/auth.guard';
import { CurrentUserPayload } from '../../types';
import { EventsService, SseMessageEvent } from './events.service';

@SkipThrottle()
@Controller('events')
@UseGuards(AuthGuard)
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Sse('orders')
  streamUserOrders(@CurrentUser() user: CurrentUserPayload): Observable<SseMessageEvent> {
    return this.eventsService.streamForUser(user.id);
  }

  @Sse('admin/orders')
  @Roles('admin', 'owner')
  streamAdminOrders(@CurrentUser() user: CurrentUserPayload): Observable<SseMessageEvent> {
    return this.eventsService.streamForAdmin(user?.id);
  }
}
