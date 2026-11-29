import { Injectable } from '@nestjs/common';
import type { Identity } from '#app/modules/auth/auth.service';
import { UserDatabase } from '#app/database/user-database';

export interface Subject { id: string; name: string; teacher: string }
export interface SubjectInput { name: string; teacher: string }

@Injectable()
export class SubjectsRepository {
  constructor(private readonly database: UserDatabase) {}
  list(identity: Identity): Promise<Subject[]> {
    return this.database.run(identity, async (client, userId) => {
      const result = await client.query<Subject>('SELECT id, name, teacher FROM subjects WHERE user_id = $1 ORDER BY created_at, id', [userId]);
      return result.rows;
    });
  }
  create(identity: Identity, input: SubjectInput): Promise<Subject> {
    return this.database.run(identity, async (client, userId) => {
      const result = await client.query<Subject>('INSERT INTO subjects (user_id, name, teacher) VALUES ($1, $2, $3) RETURNING id, name, teacher', [userId, input.name, input.teacher]);
      return result.rows[0]!;
    });
  }
  update(identity: Identity, id: string, input: SubjectInput): Promise<Subject | null> {
    return this.database.run(identity, async (client, userId) => {
      const result = await client.query<Subject>('UPDATE subjects SET name = $1, teacher = $2, updated_at = now() WHERE id = $3 AND user_id = $4 RETURNING id, name, teacher', [input.name, input.teacher, id, userId]);
      return result.rows[0] ?? null;
    });
  }
  async remove(identity: Identity, id: string): Promise<boolean> {
    return this.database.run(identity, async (client, userId) => {
      const result = await client.query('DELETE FROM subjects WHERE id = $1 AND user_id = $2 RETURNING id', [id, userId]);
      return result.rows.length > 0;
    });
  }
}
