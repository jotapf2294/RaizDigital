import type { RaizDigitalDatabase } from '@/db/database';
import type { BackupLog } from '@/domain/entities';
import { backupLogSchema } from '@/domain/schemas';
import { BaseRepository } from './base-repository';

export class BackupsLogRepository extends BaseRepository<BackupLog> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.backupsLog, 'backup_log', backupLogSchema, { emitOutbox: false });
  }

  async listRecent(limit = 20): Promise<BackupLog[]> {
    const items = await this.db.backupsLog.orderBy('createdAt').reverse().limit(limit).toArray();
    return items.filter(item => !item.deletedAt);
  }
}
