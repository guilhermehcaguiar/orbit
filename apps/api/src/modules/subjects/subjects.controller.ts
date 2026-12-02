import { BadRequestException, Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post, Put, Req, UseGuards, type PipeTransform } from '@nestjs/common';
import { accountMessages, checkSubjectInput, type AccountSubjectInput } from '@orbit/contracts';
import { SessionGuard, type AuthenticatedRequest } from '#app/modules/auth/session.guard';
import { SubjectsRepository } from './subjects.repository.js';

/** Aplica o contrato compartilhado da Subject da conta ao corpo da requisição. */
class SubjectInputPipe implements PipeTransform<unknown, AccountSubjectInput> {
  transform(value: unknown) {
    const checked = checkSubjectInput(value);
    if (!checked.ok) throw new BadRequestException(checked.message);
    return checked.value;
  }
}

@Controller({ path: 'subjects', version: '1' })
@UseGuards(SessionGuard)
export class SubjectsController {
  constructor(private readonly subjects: SubjectsRepository) {}
  @Get()
  list(@Req() request: AuthenticatedRequest) { return this.subjects.list(request.identity); }
  @Post()
  create(@Req() request: AuthenticatedRequest, @Body(SubjectInputPipe) input: AccountSubjectInput) { return this.subjects.create(request.identity, input); }
  @Put(':id')
  async update(@Req() request: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string, @Body(SubjectInputPipe) input: AccountSubjectInput) {
    const subject = await this.subjects.update(request.identity, id, input);
    if (!subject) throw new NotFoundException(accountMessages.subjectNotFound);
    return subject;
  }
  @Delete(':id')
  @HttpCode(204)
  async remove(@Req() request: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    if (!await this.subjects.remove(request.identity, id)) throw new NotFoundException(accountMessages.subjectNotFound);
  }
}
