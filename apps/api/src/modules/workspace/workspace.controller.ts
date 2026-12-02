import { BadRequestException, Body, Controller, Get, Put, Req, Res, UseGuards, type PipeTransform } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { checkWorkspaceSave, type WorkspaceSave } from '@orbit/contracts';
import { SessionGuard, type AuthenticatedRequest } from '#app/modules/auth/session.guard';
import { WorkspaceRepository } from './workspace.repository.js';

class WorkspaceSavePipe implements PipeTransform<unknown, WorkspaceSave> {
  transform(value: unknown) {
    const checked = checkWorkspaceSave(value);
    if (!checked.ok) throw new BadRequestException(checked.message);
    return checked.value;
  }
}

@Controller({ path: 'workspace', version: '1' })
@UseGuards(SessionGuard)
export class WorkspaceController {
  constructor(private readonly workspaces: WorkspaceRepository) {}

  @Get()
  read(@Req() request: AuthenticatedRequest) { return this.workspaces.read(request.identity); }

  /** 200 com a nova revisão, ou 409 com o documento atual quando outro aparelho gravou antes. */
  @Put()
  async save(@Req() request: AuthenticatedRequest, @Body(WorkspaceSavePipe) input: WorkspaceSave, @Res({ passthrough: true }) reply: FastifyReply) {
    const result = await this.workspaces.save(request.identity, input.document, input.revision);
    if (!result.saved) reply.status(409);
    return result;
  }
}
