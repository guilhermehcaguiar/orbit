import { Injectable, NotFoundException } from '@nestjs/common';
import type { Identity } from '#app/modules/auth/auth.service';
import { SubjectsRepository, type SubjectInput } from './subjects.repository.js';

@Injectable()
export class SubjectsService {
  constructor(private readonly subjects: SubjectsRepository) {}
  list(identity: Identity) { return this.subjects.list(identity); }
  create(identity: Identity, input: SubjectInput) { return this.subjects.create(identity, input); }
  async update(identity: Identity, id: string, input: SubjectInput) {
    const subject = await this.subjects.update(identity, id, input);
    if (!subject) throw new NotFoundException('Disciplina não encontrada.');
    return subject;
  }
  async remove(identity: Identity, id: string) {
    if (!await this.subjects.remove(identity, id)) throw new NotFoundException('Disciplina não encontrada.');
  }
}
