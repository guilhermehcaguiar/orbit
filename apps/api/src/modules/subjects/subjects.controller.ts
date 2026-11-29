import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsString, Length, MaxLength } from 'class-validator';
import { SessionGuard, type AuthenticatedRequest } from '#app/modules/auth/session.guard';
import { SubjectsService } from './subjects.service.js';

class SubjectInput {
  @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @Length(1, 100)
  name!: string;

  @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MaxLength(100)
  teacher: string = '';
}

@Controller({ path: 'subjects', version: '1' })
@UseGuards(SessionGuard)
export class SubjectsController {
  constructor(private readonly subjects: SubjectsService) {}
  @Get()
  list(@Req() request: AuthenticatedRequest) { return this.subjects.list(request.identity); }
  @Post()
  create(@Req() request: AuthenticatedRequest, @Body() input: SubjectInput) { return this.subjects.create(request.identity, input); }
  @Put(':id')
  update(@Req() request: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: SubjectInput) {
    return this.subjects.update(request.identity, id, input);
  }
  @Delete(':id')
  @HttpCode(204)
  remove(@Req() request: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) { return this.subjects.remove(request.identity, id); }
}
