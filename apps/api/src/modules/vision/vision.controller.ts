import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiMutation, ApiProblems, ApiSession } from '../../common/api-docs';
import type { AuthContext } from '../../common/auth-context';
import { CurrentUser } from '../../common/auth-context';
import { UuidParam } from '../../common/params';
import { ImageFileDto, UploadSlotDto, UploadSlotInputDto } from './dto/file.dto';
import {
  ListVisionItemsQueryDto,
  VisionItemDto,
  VisionItemInputDto,
  VisionItemPatchDto,
  VisionOrderInputDto,
} from './dto/vision-item.dto';
import { FilesService } from './files.service';
import { VisionItemsService } from './vision-items.service';

@ApiTags('vision')
@ApiSession()
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post('upload-slots')
  @ApiOperation({
    operationId: 'createUploadSlot',
    summary: 'Reserve an upload and get the URL to send the image to',
    description:
      'Images only (JPEG, PNG, WebP), up to 5 MB. The file goes straight to the store with the returned ' +
      'request; then `confirm` it. A slot that is not confirmed within an hour is discarded.',
  })
  @ApiMutation()
  @ApiProblems(409)
  @ApiCreatedResponse({ type: UploadSlotDto })
  createSlot(@CurrentUser() user: AuthContext, @Body() input: UploadSlotInputDto): Promise<UploadSlotDto> {
    return this.files.createSlot(user, input);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'confirmUpload',
    summary: 'Check what was uploaded and make the file usable',
    description:
      'Verifies that the object exists, that it has the promised size and that its first bytes are an ' +
      'image of the declared type; reads its dimensions. Repeating it is harmless.',
  })
  @ApiMutation()
  @ApiProblems(404, 409)
  @ApiOkResponse({ type: ImageFileDto })
  confirm(@Param('id', UuidParam) id: string): Promise<ImageFileDto> {
    return this.files.confirm(id);
  }
}

@ApiTags('vision')
@ApiSession()
@Controller('vision-items')
export class VisionItemsController {
  constructor(private readonly items: VisionItemsService) {}

  @Get()
  @ApiOperation({ operationId: 'listVisionItems', summary: 'The vision board, in its order' })
  @ApiOkResponse({ type: [VisionItemDto] })
  list(@Query() query: ListVisionItemsQueryDto): Promise<VisionItemDto[]> {
    return this.items.list(query.goalId);
  }

  @Post()
  @ApiOperation({
    operationId: 'createVisionItem',
    summary: 'Put a confirmed image on the board, at the end',
  })
  @ApiMutation()
  @ApiProblems(409)
  @ApiCreatedResponse({ type: VisionItemDto })
  create(@Body() input: VisionItemInputDto): Promise<VisionItemDto> {
    return this.items.create(input);
  }

  @Put('order')
  @ApiOperation({ operationId: 'reorderVisionItems', summary: 'Set the order of the whole board' })
  @ApiMutation()
  @ApiOkResponse({ type: [VisionItemDto] })
  reorder(@Body() input: VisionOrderInputDto): Promise<VisionItemDto[]> {
    return this.items.reorder(input.ids);
  }

  @Patch(':id')
  @ApiOperation({ operationId: 'updateVisionItem', summary: 'Change the caption or the goal of an image' })
  @ApiMutation()
  @ApiProblems(404)
  @ApiOkResponse({ type: VisionItemDto })
  update(@Param('id', UuidParam) id: string, @Body() patch: VisionItemPatchDto): Promise<VisionItemDto> {
    return this.items.update(id, patch);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    operationId: 'deleteVisionItem',
    summary: 'Remove an image from the board and from the store',
  })
  @ApiMutation()
  @ApiProblems(404)
  @ApiNoContentResponse()
  remove(@Param('id', UuidParam) id: string): Promise<void> {
    return this.items.remove(id);
  }
}
