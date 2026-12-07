import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthGuard } from '../../common/guards/auth.guard';
import { CurrentUserPayload } from '../../types';
import { CreateReviewDto, ReplyReviewDto } from './dto/review.dto';
import { ReviewsService } from './reviews.service';

@Controller()
@UseGuards(AuthGuard)
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post('products/:productId/reviews')
  @HttpCode(HttpStatus.CREATED)
  async createReview(
    @Param('productId', ParseUUIDPipe) productId: string,
    @CurrentUser() user: CurrentUserPayload,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviewsService.createReview(productId, user, dto);
  }

  @Patch('reviews/:id/reply')
  @Roles('admin', 'owner')
  async replyReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplyReviewDto,
  ) {
    return this.reviewsService.replyReview(id, dto);
  }

  @Delete('reviews/:id')
  async deleteReview(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.reviewsService.deleteReview(id, user);
  }
}
