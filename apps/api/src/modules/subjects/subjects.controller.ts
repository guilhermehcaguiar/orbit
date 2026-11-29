import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsString, Length, MaxLength } from 'class-validator';
import { SessionGuard, type AuthenticatedRequest } from '#app/modules/auth/session.guard';
import { SubjectsRepository } from './subjects.repository.js';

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
  constructor(private readonly subjects: SubjectsRepository) {}
  @Get()
  list(@Req() request: AuthenticatedRequest) { return this.subjects.list(request.identity); }
  @Post()
  create(@Req() request: AuthenticatedRequest, @Body() input: SubjectInput) { return this.subjects.create(request.identity, input); }
  @Put(':id')
  async update(@Req() request: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: SubjectInput) {
    const subject = await this.subjects.update(request.identity, id, input);
    if (!subject) throw new NotFoundException('Disciplina não encontrada.');
    return subject;
  }
  @Delete(':id')
  @HttpCode(204)
  async remove(@Req() request: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    if (!await this.subjects.remove(request.identity, id)) throw new NotFoundException('Disciplina não encontrada.');
  }
}
